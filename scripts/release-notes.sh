#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 4 ]]; then
  echo "Usage: $0 <tag> <previous-tag or empty> <package-path> <output-file>" >&2
  exit 2
fi
tag="$1"
previous_tag="$2"
package_path="$3"
output="$4"
range="${previous_tag:+${previous_tag}..}${tag}"

groups=("feat:Features" "fix:Bug Fixes" "perf:Performance" "revert:Reverts" ":Other")
skipped_types=" build chore ci docs refactor style test "
title_pattern='^([a-z]+)(\(([^)]*)\))?(!)?: (.+)$'

workspace_dependencies() {
  git ls-tree -r --name-only "$tag" -- "$package_path" |
    grep -E '(^|/)package\.json$' |
    while read -r manifest; do
      git show "${tag}:${manifest}" |
        jq -r '[.dependencies, .devDependencies] | map(. // {}) | add | to_entries[] | select(.value | startswith("workspace:")) | .key'
    done |
    sort -u
}

library_paths() {
  local names library name
  names="$(workspace_dependencies)"
  [[ -n "$names" ]] || return 0
  while read -r library; do
    git cat-file -e "${tag}:${library}/package.json" 2>/dev/null || continue
    name="$(git show "${tag}:${library}/package.json" | jq -r '.name // empty')"
    if grep -Fxq -- "$name" <<<"$names"; then
      echo "$library"
    fi
  done < <(git ls-tree -d --name-only "$tag" libs/)
}

pull_requests() {
  local path="$1" merge subject title
  git log --first-parent --merges --format='%H' "$range" |
    while read -r merge; do
      if git diff --quiet "${merge}^1" "$merge" -- "$path"; then
        continue
      fi
      subject="$(git log -1 --format='%s' "$merge")"
      [[ "$subject" =~ ^Merge\ pull\ request\ \#([0-9]+) ]] || continue
      title="$(git log -1 --format='%b' "$merge" | sed -n '/[^[:space:]]/{p;q;}')"
      printf '%s\t%s\n' "${BASH_REMATCH[1]}" "${title:-$subject}"
    done
}

group_type() {
  local title="$1"
  if [[ "$title" =~ $title_pattern ]]; then
    echo "${BASH_REMATCH[1]}"
  fi
}

entry() {
  local number="$1" title="$2" scope="" breaking="" description="$2"
  if [[ "$title" =~ $title_pattern ]]; then
    scope="${BASH_REMATCH[3]}"
    breaking="${BASH_REMATCH[4]}"
    description="${BASH_REMATCH[5]}"
  fi
  printf -- '- %s%s%s (#%s)\n' \
    "${scope:+_(${scope})_ }" "${breaking:+[**breaking**] }" "${description^}" "$number"
}

section() {
  local prs="$1" group type heading number title title_type found
  for group in "${groups[@]}"; do
    type="${group%%:*}"
    heading="${group#*:}"
    found=""
    while IFS=$'\t' read -r number title; do
      [[ -n "$number" ]] || continue
      title_type="$(group_type "$title")"
      if [[ -n "$type" && "$title_type" != "$type" ]]; then
        continue
      fi
      if [[ -z "$type" ]]; then
        [[ " feat fix perf revert " != *" ${title_type} "* ]] || continue
        [[ -z "$title_type" || "$skipped_types" != *" ${title_type} "* ]] || continue
      fi
      if [[ -z "$found" ]]; then
        printf '\n### %s\n\n' "$heading"
        found=1
      fi
      entry "$number" "$title"
    done <<<"$prs"
  done
}

: >"$output"
for path in "$package_path" $(library_paths); do
  notes="$(section "$(pull_requests "$path")")"
  if [[ -n "$notes" ]]; then
    {
      [[ -s "$output" ]] && echo
      echo "## ${path}"
      echo "$notes"
    } >>"$output"
  fi
done

if [[ ! -s "$output" ]]; then
  echo "No changes in \`${package_path}\` or the workspace libraries it uses." >"$output"
fi
