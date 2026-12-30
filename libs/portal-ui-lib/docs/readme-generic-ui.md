# Generic UI Components

The generic UI is a reusable set of Angular components for building consistent and maintainable micro frontends across the application. The library provides generic implementations for common UI patterns such as list views and detail views.

## Generic UI web components: generic-list-view, generic-detail-view, search-list-dynamic-page

The generic UI consists of the following web components:

- `generic-list-view`: Component for displaying, creating and deleting resources in a list.
- `generic-detail-view`: Component for displaying a single resource.
- `search-list-dynamic-page`: Full-page list view with a Fiori Dynamic Page layout, a paged table (via `mfp-declarative-table`), and an optional create/edit form via `pm-resource-form-modal`.

## Configuration of the generic UI components

### Luigi clientPermissions for the namespace URL parameter in generic list and detail nodes

Luigi nodes that use `generic-list-view` or `generic-detail-view` and write or clear the core `namespace` URL parameter must declare:

```json
{
  "clientPermissions": {
    "urlParameters": {
      "namespace": { "read": true, "write": true }
    }
  }
}
```

The Search List (`search-list-dynamic-page`) uses the `~q`, `~page`, `~limit`, and `~tab` node parameters. It needs no core URL-parameter permissions. Old unprefixed search parameters are ignored.

### Configure a node to use generic-list-view

To use the generic list view, adjust the node's `content-configuration` in these steps:

1. Set the node properties `url` and `webcomponent` so that the node loads the `generic-list-view` web component.
2. Set the node property `navigationContext`.
3. Add `context.resourceDefinition` with the fields `apiGroup`, `version`, `entityCollection`, `entity`, `scope` and `namespace`, and optionally `readyCondition`, `availableWhenNotReady` and `permissionsDefinition`.
4. Add `context.resourceDefinition.ui` with `logoUrl` and the `listView` definition.
5. Optionally add `ui.detailView` and `ui.createView` to `context.resourceDefinition.ui`.

Full examples are in [Example content configuration: Accounts node with generic-list-view](#example-content-configuration-accounts-node-with-generic-list-view) and [Example content configuration: namespaced HttpBin node with generic-list-view](#example-content-configuration-namespaced-httpbin-node-with-generic-list-view).

#### Step 1 of configuring the generic list view: set url and webcomponent

Set these node properties in the node's `content-configuration` to load `generic-list-view`:

- `"url": "/assets/platform-mesh-portal-ui-wc.js#generic-list-view"`: points to the web component.
- `"webcomponent": {"selfRegistered": true, "type": "module"}`: tells Luigi to register the web component.

#### Step 2 of configuring the generic list view: set navigationContext

Set the node property `navigationContext`, for example `"navigationContext": "accounts"`. It provides the navigation context for easy navigation between the entity view and the list view of `generic-list-view`.

#### Step 3 of configuring the generic list view: define context.resourceDefinition

In the node's `"context"`, the `"resourceDefinition"` describes the resource that `generic-list-view` shows. These fields must be specified: `apiGroup`, `version`, `entityCollection`, `entity`, `scope`, `namespace`.

`resourceDefinition` also accepts the optional fields `readyCondition`, `availableWhenNotReady` and `permissionsDefinition`, described in the next sections.

##### resourceDefinition.readyCondition: when a generic UI resource is treated as ready

`context.resourceDefinition` has an optional field `readyCondition` that describes when the resource is treated as ready. It is an object that contains two fields:

- `jsonPathExpression`: JSONPath expression used to evaluate at runtime whether the resource is ready.
- `property`: JSON path(s) used to generate the GraphQL fields that fetch the data needed for the readiness evaluation.

```json
{
  "readyCondition": {
    "jsonPathExpression": "status.conditions[?(@.type=='Ready' && @.status=='True')]",
    "property": ["status.conditions.status", "status.conditions.type"]
  }
}
```

##### resourceDefinition.availableWhenNotReady: keep a not-ready resource available

`context.resourceDefinition.availableWhenNotReady` is an optional boolean (default: `false`). When set to `true`, a resource remains available for navigation and actions while its `readyCondition` evaluates to false. A resource with `metadata.deletionTimestamp` remains unavailable regardless of this setting.

##### resourceDefinition.permissionsDefinition: permission checks in the generic UI

`context.resourceDefinition` also accepts an optional `permissionsDefinition` object that enables instance-level and resource-level permission checks and gating:

- `group`: API group of the resource (e.g. `"core.platform-mesh.io"`).
- `resource`: plural resource name used as the permission key (e.g. `"HttpBins"`).
- `entityActions`: array of actions checked per instance (e.g. `["get", "update", "delete"]`). Controls whether edit/delete buttons are shown on the detail view. When empty, no per-instance checks are performed.
- `resourceActions`: array of resource-level actions (e.g. `["create", "list", "watch"]`).
- `entityContextKey`: the context key used to resolve the current entity name for the permission lookup.

```json
{
  "permissionsDefinition": {
    "group": "core.platform-mesh.io",
    "resource": "HttpBins",
    "entityActions": ["get", "update", "delete"],
    "resourceActions": ["create", "list", "watch"],
    "entityContextKey": "httpbinId"
  }
}
```

When permissions are known for a resource, the list view hides the create button when `create` is missing, skips list requests when `list` is missing, and does not open the live-update subscription when `watch` is missing. If permissions for the resource are unknown, everything is shown (fail-open).

#### Step 4 of configuring the generic list view: define ui and ui.listView

`context.resourceDefinition.ui` contains:

- `"logoUrl"`: resource type logo shown in the view header.
- The view definitions `listView`, `detailView` and `createView`, described in [List View Configuration](#list-view-configuration-for-generic-list-view-and-search-list-dynamic-page), [Detail View Configuration](#detail-view-configuration-for-generic-detail-view) and [Create View Configuration](#create-view-configuration-the-create-and-edit-form-of-the-generic-ui).

The Accounts example also sets `"resourceImageProperty": "spec.image"` in `ui`.

For `generic-list-view`, define `ui.listView` as described in [List View Configuration](#list-view-configuration-for-generic-list-view-and-search-list-dynamic-page).

#### Step 5 of configuring the generic list view: optionally define ui.detailView and ui.createView

Optionally add `ui.detailView` (see [Detail View Configuration](#detail-view-configuration-for-generic-detail-view)) and `ui.createView` (see [Create View Configuration](#create-view-configuration-the-create-and-edit-form-of-the-generic-ui)) to `context.resourceDefinition.ui`. Without `createView`, resources cannot be created.

### List View Configuration for generic-list-view and search-list-dynamic-page

`context.resourceDefinition.ui.listView` defines how resources are displayed in table format by `generic-list-view` and `search-list-dynamic-page`. It accepts the settings described in the following sections.

#### listView.resourceURL: row click navigation target

`listView.resourceURL` is an optional absolute path that a **row click** navigates to. It supports `{resource.<dot.path>}` and `{context.<dot.path>}` placeholders, resolved against the clicked row and the current Luigi context respectively (e.g. `"/workspaces/{context.organization}/components/{resource.metadata.name}"`). When set, it overrides the default relative navigation to the row's detail view. This lets a flat/global list link into an entity-scoped path that it cannot reach via the usual relative `navigate(name)`. Placeholders that resolve to `undefined` or `null` are left literal. Without `resourceURL`, a row click still requires a `detailView` to be present and navigates relatively to the row's own detail page.

#### listView.accessReview: list accessible Account resources from the kcp access virtual workspace

`listView.accessReview` is optional and applies to a list of `Account` resources. Set it to `true`, or to an object `{ "gatewayCluster": "<name>" }` to name the GraphQL gateway endpoint of the access virtual workspace (default `single-access`).

When set, the list is read from the access virtual workspace of kcp instead of listing the resources: a `createSelfClusterAccessReview` mutation is sent to that gateway endpoint, addressed to the current workspace by the `clusterTarget` extension. The list shows the accounts directly below the current workspace that the user can access, also for a user who may not list all accounts.

If the review cannot be answered (the virtual workspace is not installed, not registered with the gateway, or fails), the list **falls back to the list of the resources** (or shows nothing where the user may not list them), so the option can be enabled before every installation serves the review.

A list from the review is not paged. It is kept up to date by a subscription to the review (`access_platform_mesh_io_v1alpha1_selfclusteraccessreviews`) on the same gateway endpoint. The virtual workspace asks its provider again every 10 seconds, so a change shows up after that long, not at once.

#### listView.overflowMode: responsive pop-in table columns

`listView.overflowMode` is `"Scroll"` (default) or `"Popin"`. It applies to resource cards and search tables.

Pop-in is a responsive table feature that adapts columns to the available container width, including on smaller screens. When space becomes limited, less important columns move into a labeled area below each row and return to the header layout as the container widens.

Example inside `resourceDefinition.ui`:

```json
{
  "listView": {
    "overflowMode": "Popin",
    "fields": [
      {
        "property": "metadata.name",
        "label": "Name",
        "columnSettings": {
          "width": "30%",
          "minWidth": "14rem",
          "importance": 10
        }
      },
      {
        "property": "spec.description",
        "label": "Description",
        "columnSettings": {
          "minWidth": "18rem",
          "importance": 5,
          "popinText": "About this account",
          "popinHidden": false
        }
      },
      {
        "value": "Account",
        "label": "Resource kind",
        "columnSettings": {
          "minWidth": "10rem",
          "importance": 0,
          "popinHidden": true
        }
      }
    ]
  }
}
```

In this example, `overflowMode: "Popin"` enables the responsive layout. `columnSettings.width` sets the column width (`30%` for Name). `minWidth` sets each column's minimum width for automatic or percentage widths. `importance` controls which columns move first: Resource kind (`0`), then Description (`5`), while Name (`10`) stays visible longest. Description appears below the row as **About this account** (`popinText`), and `popinHidden: false` keeps its value visible. Resource kind disappears instead (`popinHidden: true`) because it only repeats the resource type. Use `popinHidden` only for redundant information, as hidden values are unavailable on narrow screens.

Column layout and pop-in settings belong in `fields[].columnSettings`; value rendering remains in `uiSettings`. For existing configurations, `uiSettings.columnWidth` remains supported; `columnSettings.width` takes precedence when provided.

#### listView.fields: table columns

`listView.fields` is an array of `FieldDefinition` objects defining the table columns. Each field's `"label"` becomes the column header, and `"property"` is a JSON path to the resource property. Fields can be grouped using the `"group"` property to display related information in a single column. The `"uiSettings"` property allows customization of rendering (format, actions, styling). See [Field Definition Properties](#field-definition-properties-for-listview-detailview-and-createview-fields).

#### listView.actions: row action buttons, including delete

`listView.actions` is an array of `FieldDefinition` objects with `displayAs: "button"` that render as row actions. In addition to navigation and modal actions, set `buttonSettings.action` to `"delete"` to open the resource deletion confirmation dialog. For example:

```json
{
  "label": "Delete",
  "uiSettings": {
    "displayAs": "button",
    "buttonSettings": {
      "action": "delete",
      "icon": "delete",
      "design": "Negative"
    }
  }
}
```

The `navigate` / `openInModal` action path (`value` or `property`) supports the same `{context.<dot.path>}` runtime interpolation as `listView.filters`.

#### listView.resourceTitle and listView.resourceDescription: list view title and subtitle

- `listView.resourceTitle`: A `FieldDefinition` object for rendering the list view title. Supports all field definition features like `uiSettings`, `value`, etc. If not provided, defaults to the plural form of the resource.
- `listView.resourceDescription`: A `FieldDefinition` object for rendering the subtitle description. Supports all field definition features. If not provided, a default description is generated.

#### listView.filters: filter tabs above the list table

`listView.filters` is an optional array of `FieldFilterDefinition` objects rendered as filter tabs above the table. Each entry defines a tab that scopes the list to rows whose `"property"` equals the given `"value"` (sent to the OpenSearch backend as the query parameter `filter.<property>=<value>`). The strip renders exactly what you author. If you want an "All / no filter" affordance, add it as a regular entry (for example `{ "label": "All", "property": "<some-field>", "value": "*" }`).

Properties per filter entry:

- `"label"`: Tab text shown to the user.
- `"property"`: Name of the resource property the filter applies to.
- `"value"`: Value compared against `"property"` when the filter is active.
  - Supports **runtime interpolation from the Luigi context**: any occurrence of `{context.<dot.path>}` is replaced with the corresponding value from the current Luigi node context before the filter is applied. Examples:
    - `"value": "{context.userId}"` → resolves to the current user's ID (e.g. `"u1"`).
    - `"value": "/users/{context.userId}/orgs/{context.orgId}"` → multiple placeholders in one string are all resolved.
    - `"value": "{context.user.email}"` → nested paths are supported.
  - If a placeholder resolves to `undefined` or `null`, it is left literal in the output (so the user sees the placeholder rather than the string `"undefined"`). This signals that the expected context key is missing.
- `"default"`: Optional boolean. When `true`, this tab is selected on initial render. If omitted on every entry, the first entry in the array is selected. On Search List page load, the `~tab=<slug>` node parameter takes precedence when it matches a filter label converted to lowercase with whitespace replaced by hyphens. For example, `~tab=default-namespace` restores the tab labelled `Default namespace`; an unknown slug falls back to the configured default or first tab.

#### listView.baselineFilters: invisible filters merged into every OpenSearch request

`listView.baselineFilters` is an optional array of `FieldFilterDefinition` objects that are **always** merged into every OpenSearch request, regardless of which filter tab is selected. Unlike `filters`, baseline entries are **not** rendered as tabs and are **not** written to the URL. They are invisible to the user and act as a persistent query scope.

- Each entry has the same `"property"` and `"value"` fields as a `filters` entry.
- `"value"` supports the same `{context.<dot.path>}` runtime interpolation as `filters`. If a placeholder cannot be resolved (the context key is missing), that baseline entry is **silently skipped** (a `console.debug` message is logged) and the request proceeds without it. No error is thrown.
- When a baseline filter and the selected tab filter set the **same property**, the **tab value wins**: the baseline value is overwritten by the tab.
- Example: scope every list and count query to the current KCP workspace path:

  ```json
  "baselineFilters": [
    { "property": "workspace_path", "value": "{context.kcpPath}" }
  ]
  ```

  When the Luigi context provides `kcpPath: "/ws/my-workspace"`, every `listResources` call (both the main list and the per-tab count queries) includes `filters: { workspace_path: "/ws/my-workspace" }`. If `kcpPath` is absent from the context, the entry is skipped and the request is sent without that filter.

#### listView.showSortSettings and server-side sorting in the Search List

- `listView.showSortSettings`: Optional boolean (default `false`). **Search List only** (`search-list-dynamic-page`; not supported by the regular list view). When `true` and at least one field in `fields` has `columnSettings.sortable: true`, a gear button (`data-testid="search-list-sort-settings-button"`) appears above the table. Clicking it opens the `mfp-declarative-table` sort settings dialog. If the table has an error or no sortable columns, the gear button is hidden.
- Search List sorting is server-side: `search-list-dynamic-page` sends `sort=<property>` and `ascending=true|false` as query parameters; it never reorders rows locally. Example wire format with two sortable columns: `fields=metadata.name,metadata.namespace&sort=metadata.name&ascending=false`. `fields` lists the columns' properties that are indexed for the resource (fetched from `<openSearchApiUrl>/resources`); the query searches only in the listed fields. `fields` is omitted when none of the columns' properties are indexed or the lookup fails.

The full sorting behaviour is described in [Sort Search List results with showSortSettings and columnSettings.sortable](#sort-search-list-results-with-showsortsettings-and-columnsettingssortable).

### Detail View Configuration for generic-detail-view

`context.resourceDefinition.ui.detailView` defines the page that `generic-detail-view` renders for an individual resource. It accepts:

- `"fields"`: Array of `FieldDefinition` objects defining which properties to display. Supports field grouping for a compact display of related data.
- `"actions"`: **Deprecated**, use `dashboard.customActions`. Array of `FieldDefinition` objects for action buttons in the detail view header. See [detailView.actions](#detailviewactions-header-buttons-of-the-generic-detail-view).
- `"showDownloadKubeconfig"`: Boolean to enable/disable the download kubeconfig button (default: `false`).
- `"resourceTitle"`: A `FieldDefinition` object for the resource title. The title is the value of its `jsonPathExpression` or `property` on the resource, then its `value`, then its `label`; `uiSettings` are not applied. If none resolves, the title is `dashboard.config.title`, then the display name or the ID of the resource.
- `"resourceDescription"`: A `FieldDefinition` object for the subtitle description, resolved the same way as `resourceTitle`. If none resolves, the description is `dashboard.config.description`, then a generated description.
- `"dashboard"`: The cards, sections and header buttons of the detail view. See [detailView.dashboard](#detailviewdashboard-cards-sections-and-header-buttons-of-the-generic-detail-view).

#### detailView.actions: header buttons of the generic detail view

> **Deprecated:** use [`detailView.dashboard.customActions`](#detailviewdashboardcustomactions-header-buttons-of-the-generic-detail-view) instead. `detailView.actions` is ignored when `dashboard.customActions` is a list, and it will be removed in a later release ([#100](https://github.com/platform-mesh/ui/issues/100)). To move an entry, put its `uiSettings.buttonSettings` into `customActions`, and add its `value` as `path` and its `requirePermission`; a path read from a resource `property` becomes a `{resource.<property>}` placeholder. The placeholder value is URL-encoded, so it fills one path segment; a property that holds a whole path cannot be moved this way.

`detailView.actions` is an array of `FieldDefinition` objects whose `uiSettings.buttonSettings` render as action buttons in the header of `generic-detail-view`, exactly as configured.

- Supported actions are `navigate`, `openInModal`, and `download-kubeconfig-from-secret-ref`. An action that cannot be executed shows an error alert when clicked.
- An action with `requirePermission` is hidden when the user lacks that permission.
- The `navigate` and `openInModal` actions use the URL from the field's `property` or static `value`, which supports `{context.<dot.path>}` runtime interpolation against the current Luigi node context. Dynamic properties must also be present in `detailView.fields`, because ordinary actions do not add fields to the detail query.

#### detailView action download-kubeconfig-from-secret-ref: download a kubeconfig from a Secret

The `download-kubeconfig-from-secret-ref` action in `detailView.actions` of `generic-detail-view` reads a core Kubernetes Secret and downloads one base64-encoded data key as YAML. Its `buttonSettings.resourceProperty` must resolve to the Secret name. For cross-namespace references, `buttonSettings.namespaceProperty` must resolve to the Secret namespace; when omitted, the resource namespace and then the current navigation namespace are used.

```json
{
  "uiSettings": {
    "buttonSettings": {
      "action": "download-kubeconfig-from-secret-ref",
      "resourceProperty": "status.kubeconfig.secretRef.name",
      "text": "Download cluster kubeconfig",
      "icon": "download-from-cloud",
      "design": "Default",
      "tooltip": "Download cluster kubeconfig",
      "namespaceProperty": "status.kubeconfig.secretRef.namespace",
      "dataKey": "kubeconfig",
      "filename": "kubeconfig.yaml"
    }
  }
}
```

| `buttonSettings` key | Required | Default                                               | Meaning                                                              |
| -------------------- | -------- | ----------------------------------------------------- | -------------------------------------------------------------------- |
| `action`             | yes      | —                                                     | `"download-kubeconfig-from-secret-ref"`, reserved for this operation |
| `resourceProperty`   | yes      | —                                                     | Resolves the Secret name                                             |
| `namespaceProperty`  | no       | resource namespace, then current navigation namespace | Resolves the Secret namespace for cross-namespace references         |
| `dataKey`            | no       | `kubeconfig`                                          | Data key of the Secret to download                                   |
| `filename`           | no       | `kubeconfig.yaml`                                     | File name of the download                                            |

The action works the same in `detailView.dashboard.customActions`, where the keys of the table are set on the entry itself instead of under `uiSettings.buttonSettings`.

For example, a namespace-local SimpleCluster reference uses `"resourceProperty": "status.kubeconfigSecretRef.name"` and omits `namespaceProperty`. The configured reference fields are included in the detail query automatically, and the action stays hidden until the Secret name and effective namespace resolve. The gateway and workspace RBAC must authorize reading the referenced Secret; use a dedicated kubeconfig Secret and least-privilege Secret-read RBAC.

#### detailView.dashboard: cards, sections and header buttons of the generic detail view

`generic-detail-view` renders its content with `<mfp-dashboard>` from `@openmfp/ngx`. `detailView.dashboard` sets the inputs of the same name; their properties are described in the [Dashboard documentation of `@openmfp/ngx`](https://github.com/openmfp/webcomponents/blob/main/docs/dashboard.md).

| `dashboard` key | Type                | Meaning                                                                                                                                                                                                                  |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config`        | `DashboardConfig`   | Dashboard settings such as `editable`, `editButtonFirst` or `buttonsSettings`. See [detailView.dashboard.config](#detailviewdashboardconfig-title-description-background-image-and-edit-mode-of-the-generic-detail-view) |
| `sections`      | `SectionConfig[]`   | Sections of the dashboard                                                                                                                                                                                                |
| `cardCatalog`   | `CardConfig[]`      | Every card the dashboard can show, with `shownByDefault` and `addable` on each. See [card catalog and saved layout](#detailviewdashboardcardcatalog-card-catalog-saved-layout-and-demo-cards)                            |
| `customActions` | `DashboardAction[]` | Header buttons. See [detailView.dashboard.customActions](#detailviewdashboardcustomactions-header-buttons-of-the-generic-detail-view)                                                                                    |

#### detailView.dashboard.config: title, description, background image and edit mode of the generic detail view

`generic-detail-view` combines `detailView.dashboard.config` with its own settings. A setting of the detail view wins when it is set:

- Title: `detailView.resourceTitle` (the value of its `jsonPathExpression` or `property` on the resource, then its `value`, then its `label`), then `config.title`, then the display name or the ID of the resource.
- Description: `detailView.resourceDescription`, resolved the same way, then `config.description`, then a generated description.
- Background image: `detailView.backgroundImageUrl`, then `config.backgroundImageUrl`. The demo mode (`neoNephosDemo` feature toggle) shows no background image, whatever is configured.
- Edit mode: `config.editable`; without it, the dashboard is editable only in the demo mode (`neoNephosDemo` feature toggle).

The other keys of `config` are passed to the dashboard as they are.

#### detailView.dashboard.cardCatalog: card catalog, saved layout and demo cards

`detailView.dashboard.cardCatalog` lists every card the dashboard can show. Every entry needs two flags:

- `shownByDefault`: the card is shown until the user removes it.
- `addable`: the card is offered in the Edit Cards dialog. A card with `shownByDefault: true` and `addable: false` is always shown and cannot be removed.

A card with `"type": "angular"` names a component that `generic-detail-view` registers: `mfp-data-fetch-list-card` (`DataFetchList`) or `mfp-data-fetch-table-card` (`DataFetchTable`) of `@openmfp/ngx`. Their inputs go in `componentInputs` and are described in the [card documentation of `@openmfp/ngx`](https://github.com/openmfp/webcomponents/blob/main/docs/mfp-cards.md); the request URL must be absolute. The components of the demo cards, such as `mfp-whats-new`, are registered as well but belong to the demo mode; do not use them in a configuration.

`generic-detail-view` takes the catalog from `detailView.dashboard.cardCatalog` and the sections from `detailView.dashboard.sections`. Each of the two that is not set falls back to the demo cards or demo sections when the `neoNephosDemo` feature toggle is on, and to an empty list otherwise. An empty list counts as set.

When the user saves in edit mode, the layout is stored in the browser per workspace, resource and user. It holds only card ids, positions and the cards and sections the user removed, so it is combined with the current catalog every time the view opens:

- The content of every card (component, inputs, label) always comes from the catalog.
- A card added to the catalog later with `shownByDefault: true` also appears for users who saved before, unless they removed it.
- A card deleted from the catalog is no longer shown, and the next save leaves it out.

A layout stored by an earlier version (`cards` and `sections` with the full card content) is converted to the new format the first time the view reads it, and stored again under the same key. The rules for combining layout and catalog are described in [Card catalog and saved layout](https://github.com/openmfp/webcomponents/blob/main/docs/dashboard.md#card-catalog-and-saved-layout).

#### detailView.dashboard.customActions: header buttons of the generic detail view

`detailView.dashboard.customActions` lists the header buttons of `generic-detail-view`. They follow the Download kubeconfig, Edit and Delete buttons of the detail view. The action names `download-kubeconfig`, `edit` and `delete` are reserved for these buttons. Each entry is a `ButtonSettings` object (`action`, `text`, `icon`, `endIcon`, `design`, `tooltip`, `modalSettings`) with these keys:

| Key                 | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`              | Target of `navigate` and `openInModal`, with `{resource.<dot.path>}` and `{context.<dot.path>}` placeholders. The properties of `{resource.*}` placeholders are added to the detail query, and their values are URL-encoded. When a placeholder stays unresolved, the button shows an error alert instead of navigating. A path without a leading `/` is relative to the detail view node, so it can point at a child node |
| `requirePermission` | Hides the button when the user lacks this permission on the resource, for example `update`                                                                                                                                                                                                                                                                                                                                 |
| `reloadOnSubmit`    | For `openInModal`: reads the resource again when the modal closes with `status: "submit"`. See [Return a result from a micro frontend](#return-a-result-from-a-micro-frontend-opened-with-the-generic-ui-openinmodal-action)                                                                                                                                                                                               |

Supported actions are `navigate`, `openInModal` and [`download-kubeconfig-from-secret-ref`](#detailview-action-download-kubeconfig-from-secret-ref-download-a-kubeconfig-from-a-secret). An action that cannot be executed shows an error alert when clicked.

#### Example: detailView.dashboard with a header button that opens a provider node in a modal

The `generic-detail-view` node below has a section with one card and two header buttons. "Edit labels" opens the hidden child node `edit-labels` in a modal and reads the resource again after a submit. "Download cluster kubeconfig" downloads the kubeconfig from the Secret the resource references.

```json
{
  "name": "clusters",
  "luigiConfigFragment": {
    "data": {
      "nodes": [
        {
          "entityType": "main.account.cluster",
          "pathSegment": "overview",
          "label": "Overview",
          "url": "/assets/platform-mesh-portal-ui-wc.js#generic-detail-view",
          "webcomponent": {
            "selfRegistered": true,
            "type": "module"
          },
          "context": {
            "resourceDefinition": {
              "apiGroup": "core_k8s_io",
              "version": "v1alpha1",
              "entityCollection": "clusters",
              "entity": "Cluster",
              "scope": "Cluster",
              "ui": {
                "detailView": {
                  "resourceTitle": { "property": "spec.displayName" },
                  "fields": [
                    { "label": "Display Name", "property": "spec.displayName" }
                  ],
                  "dashboard": {
                    "config": { "editable": true },
                    "sections": [{ "id": "overview", "title": "Overview" }],
                    "cardCatalog": [
                      {
                        "id": "events",
                        "label": "Events",
                        "sectionId": "overview",
                        "w": 6,
                        "type": "angular",
                        "component": "mfp-data-fetch-list-card",
                        "shownByDefault": true,
                        "addable": true,
                        "componentInputs": {
                          "data": {
                            "request": {
                              "url": "https://events.example.com/clusters/events"
                            },
                            "path": "$.events"
                          },
                          "fieldDefinition": { "property": "message" }
                        }
                      }
                    ],
                    "customActions": [
                      {
                        "action": "openInModal",
                        "text": "Edit labels",
                        "icon": "tag",
                        "path": "edit-labels",
                        "modalSettings": {
                          "title": "Edit labels",
                          "size": "m"
                        },
                        "requirePermission": "update",
                        "reloadOnSubmit": true
                      },
                      {
                        "action": "download-kubeconfig-from-secret-ref",
                        "text": "Download cluster kubeconfig",
                        "icon": "download-from-cloud",
                        "resourceProperty": "status.kubeconfig.secretRef.name",
                        "namespaceProperty": "status.kubeconfig.secretRef.namespace"
                      }
                    ]
                  }
                }
              }
            }
          },
          "children": [
            {
              "pathSegment": "edit-labels",
              "label": "Edit labels",
              "hideFromNav": true,
              "url": "https://clusters.provider.example/edit-labels"
            }
          ]
        }
      ]
    }
  }
}
```

The micro frontend of `edit-labels` belongs to the provider. After saving, it closes the modal with a result, and the detail view reads the cluster again:

```ts
LuigiClient.linkManager().goBack({ status: 'submit' });
```

Closing the modal in any other way (the close button, ESC, or `goBack` with `status: 'cancelled'`) keeps the current resource.

### Create View Configuration: the create and edit form of the generic UI

`context.resourceDefinition.ui.createView` defines the shared form for creating and editing resources, used by `generic-list-view`, `generic-detail-view` and `search-list-dynamic-page`. Edit intentionally reuses `createView.fields` in both the table and detail views; there is no separate `editView` configuration. The detail view uses the `pm-resource-form-modal` facade, and the table uses the dialogs in `mfp-declarative-table-card`. Both build their fields from the same configuration and use `mfp-resource-form-dialog` from `@openmfp/ngx`. The delete flow in the detail view uses `mfp-delete-confirmation-dialog` from `@openmfp/ngx`, driven by the signals `deleteDialogOpen` and `deleteConfig`.

- `"fields"`: Array of `FieldDefinition` objects defining form fields. Supports the `"required"` flag to indicate mandatory fields. Use `"values"` to provide a static list of options, or `"dynamicValuesDefinition"` to fetch options via a GraphQL query (requires `"gqlQuery"`, `"operation"`, `"key"` for the display value, and `"value"` for the actual value). Fields that represent **arrays of objects** (e.g. `status.conditions`) are declared with a `"property"` pointing at the array plus a nested `"propertyCollection"` of sub-`FieldDefinition`s; see the [`propertyCollection` reference](#fielddefinition-propertycollection-fields-for-arrays-of-objects).
- For namespaced resources, the create form automatically adds a required `metadata.namespace` field with dynamic namespace options **only when no namespace is already resolved**, i.e. no namespace is selected in the navigation context (`namespaceId`) and the URL search param `namespace` is `-all-` (or missing). When a namespace is already resolved, it is reused on create, so the field is omitted.

On edit, `metadata.name`, `spec.alias`, `spec.type`, and `metadata.namespace` are shown but disabled.

#### Example: dependent createView form fields with `{form.<property>}` placeholders

In `createView.fields` of the generic UI, one field's options can depend on another field's value in the same form. The example wires a `spec.secretRef.name` select to the currently chosen `metadata.namespace`: picking a namespace loads the matching secrets, changing the namespace clears the secret and refetches, and clearing the namespace leaves the secret empty.

Two pieces work together:

- `"dynamicValuesDefinition.gqlQueryVariables"` uses `{form.<property>}` placeholders to inject parent form values into the GraphQL query. Dependencies are inferred automatically from every placeholder in these variable values, including multiple placeholders in a single string. Repeated references to the same property count as one dependency. `{context.*}` placeholders and literal values do not create form dependencies. When a parent changes, the child's current value is cleared and its options are refetched.
- Both fields are top-level in the same `createView.fields` array. The dependency is one level deep: `spec.secretRef.name` depends on `metadata.namespace`, and `metadata.namespace` itself must not reference other form fields in its query variables.

```json
{
  "fields": [
    {
      "label": "Namespace",
      "property": "metadata.namespace",
      "required": true
    },
    {
      "label": "Secret",
      "property": "spec.secretRef.name",
      "required": true,
      "dynamicValuesDefinition": {
        "operation": "v1.Secrets.items",
        "gqlQuery": "query ($namespace: String!) { v1 { Secrets(namespace: $namespace) { items { metadata { name } } } } }",
        "gqlQueryVariables": {
          "namespace": "{form.metadata.namespace}"
        },
        "value": "metadata.name",
        "key": "metadata.name"
      }
    }
  ]
}
```

Behaviour of dependent createView form fields at runtime:

| Situation                                                               | Child field value | Child field options                            |
| ----------------------------------------------------------------------- | ----------------- | ---------------------------------------------- |
| Create-open, parent empty                                               | empty             | empty — no query is sent                       |
| Parent gets a value                                                     | cleared           | fetched for the current parent value           |
| Parent cleared                                                          | cleared           | empty — no query is sent                       |
| Edit-open with prefilled parent + child                                 | both preserved    | fetched for the loaded parent value            |
| Request still in flight                                                 | —                 | submit is disabled until the request resolves  |
| Stale response (parent changed again before the first response arrived) | —                 | discarded; only the latest response is applied |

Rules for dependent createView form fields:

- Only one-level dependencies are supported. Duplicate field names, self-dependencies and transitive chains (A → B → C) prevent the dialog from opening and show an error alert.
- Multiple parents are allowed (for example, variable values containing `{form.a}` and `{form.b}`); the field stays empty until every in-form parent has a non-empty value.
- Multiple children may depend on the same parent; each is cleared and refetched independently.
- A parent absent from the form has no change trigger, but does not prevent the context-aware resolver from running. When `metadata.namespace` has no form value, `{form.metadata.namespace}` uses the effective context namespace, regardless of the GraphQL variable name. An empty in-form parent still blocks loading.
- The GraphQL variable named `namespace` also falls back to the effective context namespace when its configured value is empty or contains an unresolved placeholder. This convention applies only to namespaced resources. Other unresolved variables block the request; they do not receive an arbitrary context value.
- Resetting a dependent required field keeps submit disabled but hides its error until the user interacts with that field. Initial validation is preserved, and unchanged seed events from option updates do not repeat it.

### Field Definition Properties for listView, detailView and createView fields

A `FieldDefinition` is an entry in the `fields`, `actions`, `resourceTitle` or `resourceDescription` of `listView`, `detailView` or `createView` in `context.resourceDefinition.ui` of the generic UI. Each field definition supports the properties described in the following sections.

#### FieldDefinition basic properties: label, property, values and form settings

- `"label"`: Display name for the field; in tables, this becomes the column heading. Set it to an empty string for a column without a visible heading.
- `"property"`: JSON path to the resource property (string, or array of strings for fallback values).
- `"propertyField"`: Use when `property` points to an object; `propertyField` selects the entry within that object to display:
  - `"key"`: The name of the field to be used for display.
  - `"transform"`: An array of text manipulations applied to the value. The available transformations are: `'uppercase'`, `'lowercase'`, `'capitalize'`, `'decode'`, `'encode'`.
- `"jsonPathExpression"`: Alternative JSONPath expression for complex data access (takes precedence over `property`).
- `"required"`: Boolean flag indicating if the field is mandatory (for create views).
- `"requirePermission"`: Optional verb (e.g. `"update"`, `"delete"`) that gates rendering of this field per row. The field is shown when the verb is granted for the row, or while the row's permissions are still unknown; it is hidden once the row's permissions are known and the verb is absent. Fields without `requirePermission` always render. Commonly used on `displayAs: "button"` action fields to hide edit/delete buttons the user is not allowed to use.
- `"values"`: Array of predefined values for selection.
- `"value"`: Static value for the field.
- `"inputType"`: Create/edit form control type (`"Text"`, `"Password"`, `"Switch"`). Use `"Switch"` for boolean toggles; table views use `uiSettings.displayAs: "boolIcon"` for read-only boolean icons instead.
- `"hint"`: Persistent help text below the create/edit form control; never submitted with the form.
- `"writeOnly"`: When `true`, the field is omitted from GraphQL read queries (including nested `propertyCollection` trees) and empty values are omitted on edit submit (e.g. secrets). Pair with `"inputType": "Password"` for masked secret inputs.
- `"placeholder"`: Functional placeholder on create/edit form inputs (not example help text; use `hint` for that).
- `"showPasswordToggle"`: When `inputType` is `"Password"`, shows a show/hide toggle inside the input (defaults to ngx behaviour when omitted).
- `"group"`: Object for grouping related fields together:
  - `"name"`: Unique identifier for the group.
  - `"label"`: Display name for the group.
  - `"delimiter"`: String used to separate grouped values.
  - `"multiline"`: Boolean flag for multiline display of grouped values (default: `true`). When `true`, values are displayed on separate lines.

#### FieldDefinition columnSettings: table column width, pop-in and sorting

`"columnSettings"` in a `FieldDefinition` configures the table column layout and responsiveness:

- `"width"`: Column width (e.g. `"200px"` or `"30%"`); replaces `uiSettings.columnWidth`.
- `"minWidth"`: Table column minimum width (default `3rem`); applies to automatic/percentage widths.
- `"importance"`: Pop-in priority; higher values stay visible longer (default `0`).
- `"popinText"`: Pop-in label; defaults to the column/group label.
- `"popinHidden"`: Hides the column content in pop-in (default `false`). Grouped columns use the first field's settings.
- `"sortable"`: When `true`, this column appears as a sort option in the sort settings dialog and header menu. Requires the field to have a non-empty string `property`. Defaults to `false`. Has no effect without `listView.showSortSettings: true`. **Search List only**: the regular list view ignores this flag. The property must be a default or filterable field of the search index; sorting by an un-indexed property causes the search service to respond with 400.

#### FieldDefinition uiSettings: how a field value is displayed

`"uiSettings"` in a `FieldDefinition` configures UI-specific display settings:

- `"labelDisplay"`: Boolean flag for applying the default emphasized style to the value.
- `"displayAs"`: Controls how the value is displayed (if nothing is provided, plain text is displayed):
  - `"secret"`: Render the value as a secret with a show/hide toggle.
  - `"boolIcon"`: Render boolean-like values (true/false, True/False, TRUE/FALSE) as icon indicators.
  - `"link"`: Render URL values as clickable links (supports http://, https://, ftp://, mailto:, tel: protocols).
  - `"tooltip"`: Render an icon with a tooltip; the tooltip text is the field value.
  - `"img"`: Render an image with the URL read from the resource property.
  - `"button"`: Render a button with the settings provided in the `buttonSettings` object.
- `"buttonSettings"`: Button settings, see [FieldDefinition uiSettings.buttonSettings](#fielddefinition-uisettingsbuttonsettings-buttons-and-button-actions).
- `"tooltipIcon"`: UI5 icon name to use with `displayAs: "tooltip"` (defaults to `hint`). Import the chosen icon from the UI5 icon library into your portal.
- `"withCopyButton"`: Boolean flag to show a copy button next to the value for easy copying to the clipboard.
- `"cssCustomization"`: Inline styles applied to the rendered value (partial `CSSStyleDeclaration`, e.g. `backgroundColor`, `fontWeight`). CSS custom properties are also supported, including inherited UI5 theme variables for icon and button colors.
- `"cssRules"`: Conditional inline styles applied based on the current value (merged on top of `cssCustomization`).
  - Supported conditions: `equals`, `notEquals`, `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`, `contains`.
  - The Display Name field in the `detailView` of the [Accounts example](#example-content-configuration-accounts-node-with-generic-list-view) shows `cssRules` in use.

#### FieldDefinition uiSettings.buttonSettings: buttons and button actions

`uiSettings.buttonSettings` in a `FieldDefinition` configures the button display (used when `displayAs: "button"`):

- `"text"`: Button label text.
- `"icon"`: UI5 icon name to display at the start of the button.
- `"endIcon"`: UI5 icon name to display at the end of the button.
- `"design"`: Button design variant (options: `"Default"`, `"Positive"`, `"Negative"`, `"Transparent"`, `"Emphasized"`, `"Attention"`).
- `"tooltip"`: Tooltip text shown on hover; also used as the button's accessible name when `text` is not set. Provide a descriptive tooltip for icon-only buttons.
- `"action"`: Action to perform when the button is clicked. `"openInModal"` and `"navigate"` use the URL from the field's `property` or static `value`. `"edit"` and `"delete"` are handled internally; `"delete"` is supported for `listView.actions` and opens the resource deletion confirmation dialog.
  - For `"navigate"` and `"openInModal"`, the resolved `value` (or `property`) supports the same `{context.<dot.path>}` **runtime interpolation** as `listView.filters`: any occurrence of `{context.<dot.path>}` is replaced with the corresponding value from the current Luigi node context before the action runs (e.g. `"value": "/workspaces/{context.workspace}/create-component"`). Placeholders that resolve to `undefined` or `null` are left literal in the output.
- `"modalSettings"`: Configuration for the modal when `action: "openInModal"`:
  - `"title"`: Modal title.
  - `"size"`: Predefined modal size (options: `"fullscreen"`, `"l"`, `"m"`, `"s"`).
  - `"width"`: Custom modal width (allowed units: `"px"`, `"%"`, `"rem"`, `"em"`, `"vh"`, `"vw"`).
  - `"height"`: Custom modal height (allowed units: `"px"`, `"%"`, `"rem"`, `"em"`, `"vh"`, `"vw"`).

#### FieldDefinition dynamicValuesDefinition: select options from a GraphQL query

`"dynamicValuesDefinition"` in a `FieldDefinition` configures dynamic value loading:

- `"operation"`: GraphQL operation name.
- `"gqlQuery"`: GraphQL query string.
- `"gqlQueryVariables"` (optional): map of GraphQL query variables keyed by the `$var` name declared in `"gqlQuery"`. Each value may contain `{context.<dot.path>}` placeholders resolved against the current Luigi node context at runtime (e.g. `{context.namespaceId}`), or `{form.<property>}` placeholders resolved against the current form's values (e.g. `{form.metadata.namespace}` for a field that depends on another form field). Values without a placeholder are sent verbatim. An exact `{form.<property>}` placeholder preserves the form value's JSON type, including numbers, booleans, arrays and objects; a placeholder embedded in a larger string is interpolated as text. Form property names are exact flat control keys and may contain dots, hyphens and slashes. The variable's GraphQL type comes from the query string's own declaration, so it is not repeated here. If `gqlQueryVariables` is omitted entirely, no variables are sent and any `$vars` in the query stay `undefined`.
- `"value"`: JSON path to the actual value in the response.
- `"key"`: JSON path to the display value in the response.

For dependent fields, see [Example: dependent createView form fields with `{form.<property>}` placeholders](#example-dependent-createview-form-fields-with-formproperty-placeholders).

#### Example: dynamicValuesDefinition with gqlQueryVariables from the Luigi context

This `FieldDefinition` populates a select from a GraphQL query that takes variables. `userId` is resolved from the Luigi context at runtime via a `{context.<dot.path>}` placeholder, while `provider` is a fixed literal:

```json
{
  "label": "Region",
  "property": "spec.region",
  "required": true,
  "dynamicValuesDefinition": {
    "operation": "inventory.v1alpha1.Regions.items",
    "gqlQuery": "query ($userId: String, $provider: String) { inventory { v1alpha1 { Regions(userId: $userId, provider: $provider) { items { metadata { name } } } } } }",
    "gqlQueryVariables": {
      "userId": "{context.userId}",
      "provider": "aws"
    },
    "value": "metadata.name",
    "key": "metadata.name"
  }
}
```

#### FieldDefinition propertyCollection: fields for arrays of objects

`"propertyCollection"` in a `FieldDefinition` is an array of `FieldDefinition` objects describing **one entry** of an array-of-objects field. Set it alongside `"property"` (which points at the array itself, e.g. `"status.conditions"`) to declare that this field represents a repeatable object entry rather than a scalar. Each sub-field is a full `FieldDefinition` (label, property, values, required, uiSettings, and even nested `propertyCollection`s if you need array-of-array-of-object).

- **Sub-field `"property"` paths**: authored the same way as top-level properties. Two authoring styles are equivalent and produce the same on-wire payload:
  - **Absolute**: the full JSON path (`"status.conditions.type"`). The generic UI strips the parent collection's `property` prefix internally, so entries land as `{"type": "...", "status": "...", ...}` on the payload, not as flat dotted keys.
  - **Relative**: just the leaf name (`"type"`). Nothing to strip; same outcome.
- Sub-fields inherit the same UI features as top-level fields: `"required"` (with `"validation": "onChange"` auto-enabled for required sub-fields), `"values"` for static selects, `"dynamicValuesDefinition"` for async selects, `"uiSettings"` for display customisation, `"disabled"` behaviour in edit mode, etc.
- Nested `"propertyCollection"` is supported (array-of-objects-with-array-of-objects). The prefix-strip rule applies recursively: each nesting layer strips its own collection `property`.

#### Example: propertyCollection for an array of Kubernetes status.conditions in createView

This `FieldDefinition` declares a `status.conditions` collection in `createView` (or in any other view that renders a `FieldDefinition`):

```json
{
  "label": "Conditions",
  "property": "status.conditions",
  "propertyCollection": [
    { "label": "Type", "property": "status.conditions.type" },
    { "label": "Status", "property": "status.conditions.status" },
    { "label": "Reason", "property": "status.conditions.reason" },
    { "label": "Message", "property": "status.conditions.message" }
  ]
}
```

At runtime this produces, in the edit form, a stack of cards, one per element of `status.conditions[]`. On submit, the payload is nested exactly as Kubernetes expects:

```json
{
  "status": {
    "conditions": [
      { "type": "Ready", "status": "True", "reason": "OK", "message": "…" },
      {
        "type": "Progressing",
        "status": "False",
        "reason": "Retry",
        "message": "…"
      }
    ]
  }
}
```

### Return a result from a micro frontend opened with the generic UI openInModal action

When a generic UI button with `buttonSettings.action` `"openInModal"` opens a micro frontend in a Luigi modal and that micro frontend needs to signal a result back (e.g. after a form submit), close the modal using Luigi's `goBack` with a payload:

```ts
LuigiClient.linkManager().goBack({
  status: 'submit',
  action: 'create',
  resource: createdResource,
});
```

Luigi wraps the argument in a `{ data }` envelope, which the parent view receives as the modal result. If the user dismisses the modal (e.g. close button or ESC) without calling `goBack`, no result data is available.

Supported values for the payload fields:

- `status`: `"submit"` | `"cancelled"`
- `action`: `"create"` | `"navigate"` | `"loadTableData"`
- `resource`: the affected resource object (optional, any type)

> **This is the only supported way to pass data back from the modal.** Any other mechanism (postMessage, shared state, etc.) is not handled by the library.

### Example content configuration: Accounts node with generic-list-view

This content configuration adds an Accounts node that uses the `generic-list-view` web component, with a `listView`, `detailView` and `createView` in `context.resourceDefinition.ui` and a child entity node `:accountId`.

The example demonstrates these features:

- **Secret fields**: The "Key" field in `listView` and the "API Key" field in `detailView` use `displayAs: "secret"` to hide sensitive data with a toggle.
- **Copy buttons**: Multiple fields include `withCopyButton: true` for easy copying to the clipboard.
- **Link display**: The "External URL" field uses `displayAs: "link"` to render URLs as clickable links.
- **Boolean display**: The "Active" field uses `displayAs: "boolIcon"` to show boolean values as icons.
- **Custom styling**: The "Key" and "Display Name" fields use `cssCustomization` for visual customization.
- **Field grouping**: Contact information is grouped using the `group` property.

```json
{
  "name": "accounts",
  "luigiConfigFragment": {
    "data": {
      "nodes": [
        {
          "pathSegment": "accounts",
          "navigationContext": "accounts",
          "label": "Accounts",
          "entityType": "main",
          "loadingIndicator": {
            "enabled": false
          },
          "keepSelectedForChildren": true,
          "url": "/assets/platform-mesh-portal-ui-wc.js#generic-list-view",
          "webcomponent": {
            "selfRegistered": true,
            "type": "module"
          },
          "context": {
            "resourceDefinition": {
              "apiGroup": "core_platform_mesh_io",
              "version": "v1alpha1",
              "entityCollection": "Accounts",
              "entity": "Account",
              "scope": "Cluster",
              "namespace": null,
              "readyCondition": {
                "jsonPathExpression": "status.conditions[?(@.type=='Ready' && @.status=='True')]",
                "property": [
                  "status.conditions.status",
                  "status.conditions.type"
                ]
              },
              "ui": {
                "logoUrl": "https://www.kcp.io/icons/logo.svg",
                "resourceImageProperty": "spec.image",
                "listView": {
                  "resourceTitle": {
                    "value": "Accounts"
                  },
                  "resourceDescription": {
                    "value": "This page displays all accounts in your environment. You can create, edit, or delete accounts as needed."
                  },
                  "fields": [
                    {
                      "property": "metadata.imgUrl",
                      "uiSettings": {
                        "displayAs": "img"
                      }
                    },
                    {
                      "label": "Name",
                      "property": "metadata.name"
                    },
                    {
                      "label": "Display Name",
                      "property": "spec.displayName"
                    },
                    {
                      "label": "Key",
                      "property": "data",
                      "propertyField": {
                        "key": "OPENAI_API_KEY",
                        "transform": ["uppercase", "encode"]
                      },
                      "uiSettings": {
                        "displayAs": "secret",
                        "withCopyButton": true,
                        "cssCustomization": {
                          "backgroundColor": "#e3f2fd",
                          "color": "#1976d2",
                          "fontWeight": "bold",
                          "textTransform": "uppercase"
                        }
                      }
                    },
                    {
                      "label": "Type",
                      "property": "spec.type"
                    },
                    {
                      "label": "Contact Info",
                      "property": "spec.email",
                      "group": {
                        "name": "contact",
                        "label": "Contact Information",
                        "delimiter": " | "
                      }
                    },
                    {
                      "label": "Phone",
                      "property": "spec.phone",
                      "group": {
                        "name": "contact",
                        "label": "Contact Information",
                        "delimiter": " | "
                      }
                    },
                    {
                      "value": "/home/members",
                      "group": {
                        "label": "Actions",
                        "name": "actions",
                        "multiline": false
                      },
                      "uiSettings": {
                        "displayAs": "button",
                        "buttonSettings": {
                          "text": "Now",
                          "endIcon": "download-from-cloud",
                          "design": "Emphasized",
                          "tooltip": "It is about time!",
                          "action": "openInModal",
                          "modalSettings": {
                            "title": "Time is precious",
                            "size": "l"
                          }
                        }
                      }
                    },
                    {
                      "property": "metadata.annotations.actionURL",
                      "group": {
                        "label": "Actions",
                        "name": "actions",
                        "multiline": false
                      },
                      "uiSettings": {
                        "displayAs": "button",
                        "buttonSettings": {
                          "text": "Download",
                          "icon": "delete",
                          "design": "Default",
                          "tooltip": "Hello there!",
                          "action": "navigate"
                        }
                      }
                    }
                  ]
                },
                "detailView": {
                  "resourceTitle": {
                    "property": "spec.displayName"
                  },
                  "resourceDescription": {
                    "property": "spec.description"
                  },
                  "actions": [
                    {
                      "value": "/accounts/namespaces",
                      "uiSettings": {
                        "displayAs": "button",
                        "buttonSettings": {
                          "text": "Now",
                          "endIcon": "download-from-cloud",
                          "design": "Emphasized",
                          "tooltip": "It is about time!",
                          "action": "openInModal",
                          "modalSettings": {
                            "title": "Time is precious",
                            "size": "m"
                          }
                        }
                      }
                    }
                  ],
                  "fields": [
                    {
                      "label": "Description",
                      "property": "spec.description"
                    },
                    {
                      "label": "Display Name",
                      "property": "spec.displayName",
                      "uiSettings": {
                        "cssCustomization": {
                          "color": "#2e7d32",
                          "fontWeight": "600"
                        },
                        "cssRules": [
                          {
                            "if": { "condition": "equals", "value": "High" },
                            "styles": { "color": "red" }
                          },
                          {
                            "if": { "condition": "equals", "value": "Medium" },
                            "styles": { "color": "orange" }
                          },
                          {
                            "if": { "condition": "equals", "value": "Low" },
                            "styles": { "color": "green" }
                          }
                        ]
                      }
                    },
                    {
                      "label": "API Key",
                      "property": "spec.credentials.apiKey",
                      "uiSettings": {
                        "displayAs": "secret",
                        "withCopyButton": true
                      }
                    },
                    {
                      "label": "Account ID",
                      "property": "metadata.uid",
                      "uiSettings": {
                        "withCopyButton": true
                      }
                    },
                    {
                      "label": "External URL",
                      "property": "spec.externalUrl",
                      "uiSettings": {
                        "displayAs": "link",
                        "withCopyButton": true
                      }
                    },
                    {
                      "label": "Active",
                      "property": "spec.active",
                      "uiSettings": {
                        "displayAs": "boolIcon"
                      }
                    },
                    {
                      "label": "Contact Info",
                      "property": "spec.email",
                      "group": {
                        "name": "contact",
                        "label": "Contact Information",
                        "delimiter": " | "
                      }
                    },
                    {
                      "label": "Phone",
                      "property": "spec.phone",
                      "group": {
                        "name": "contact",
                        "label": "Contact Information",
                        "delimiter": " | "
                      }
                    }
                  ]
                },
                "createView": {
                  "fields": [
                    {
                      "label": "Name",
                      "property": "metadata.name",
                      "required": true
                    },
                    {
                      "label": "Type",
                      "property": "spec.type",
                      "required": true,
                      "values": ["account"]
                    },
                    {
                      "label": "Display Name",
                      "property": "spec.displayName"
                    },
                    {
                      "label": "Conditions",
                      "property": "status.conditions",
                      "propertyCollection": [
                        {
                          "label": "Type",
                          "property": "status.conditions.type"
                        },
                        {
                          "label": "Message",
                          "property": "status.conditions.message"
                        }
                      ]
                    },
                    {
                      "label": "Description",
                      "property": "spec.description"
                    },
                    {
                      "label": "City",
                      "property": "spec.city",
                      "required": true,
                      "dynamicValuesDefinition": {
                        "operation": "cities",
                        "gqlQuery": "subscription { cities { data { id name } } }",
                        "value": "data.id",
                        "key": "data.name"
                      }
                    }
                  ]
                }
              }
            }
          },
          "children": [
            {
              "pathSegment": ":accountId",
              "hideFromNav": true,
              "keepSelectedForChildren": false,
              "defineEntity": {
                "id": "account",
                "contextKey": "accountId",
                "dynamicFetchId": "account"
              },
              "context": {
                "accountId": ":accountId",
                "resourceId": ":accountId"
              }
            }
          ]
        }
      ]
    }
  }
}
```

### Example content configuration: namespaced HttpBin node with generic-list-view

This content configuration uses `generic-list-view` for the namespaced HttpBin resource below the namespace entity (`entityType` `main.core_platform-mesh_io_account.namespace`). It uses `status.ready` as `readyCondition`, lets users create resources by name, and adds a `generic-detail-view` Dashboard node for each HttpBin.

```json
{
  "name": "httpbins",
  "creationTimestamp": "2022-05-17T11:37:17Z",
  "luigiConfigFragment": {
    "data": {
      "nodes": [
        {
          "pathSegment": "orchestrate_platform-mesh_io_httpbins",
          "navigationContext": "orchestrate_platform-mesh_io_httpbins",
          "label": "Http Bins",
          "icon": "paint-bucket",
          "order": 800,
          "entityType": "main.core_platform-mesh_io_account.namespace",
          "loadingIndicator": {
            "enabled": false
          },
          "keepSelectedForChildren": true,
          "url": "/assets/platform-mesh-portal-ui-wc.js#generic-list-view",
          "webcomponent": {
            "selfRegistered": true,
            "type": "module"
          },
          "context": {
            "resourceDefinition": {
              "apiGroup": "orchestrate_platform_mesh_io",
              "entityCollection": "HttpBins",
              "entity": "HttpBin",
              "version": "v1alpha1",
              "scope": "Namespaced",
              "namespace": null,
              "readyCondition": {
                "jsonPathExpression": "status.ready",
                "property": ["status.ready"]
              },
              "ui": {
                "logoUrl": "https://www.kcp.io/icons/logo.svg",
                "listView": {
                  "fields": [
                    {
                      "label": "Name",
                      "property": "metadata.name"
                    },
                    {
                      "label": "Ready",
                      "property": "status.ready",
                      "uiSettings": {
                        "displayAs": "boolIcon"
                      }
                    },
                    {
                      "label": "Link",
                      "property": "status.url",
                      "uiSettings": {
                        "displayAs": "link"
                      }
                    }
                  ]
                },
                "detailView": {},
                "createView": {
                  "fields": [
                    {
                      "label": "Name",
                      "property": "metadata.name",
                      "required": true
                    }
                  ]
                }
              }
            }
          },
          "children": [
            {
              "pathSegment": ":httpbinId",
              "hideFromNav": true,
              "keepSelectedForChildren": false,
              "defineEntity": {
                "id": "orchestrate_platform-mesh_io_httpbin",
                "contextKey": "httpbinId"
              },
              "context": {
                "accountId": ":accountId",
                "namespaceId": ":namespaceId",
                "resourceId": ":httpbinId"
              }
            }
          ]
        },
        {
          "entityType": "main.core_platform-mesh_io_account.namespace.orchestrate_platform-mesh_io_httpbin",
          "pathSegment": "dashboard",
          "label": "Dashboard",
          "url": "/assets/platform-mesh-portal-ui-wc.js#generic-detail-view",
          "webcomponent": {
            "selfRegistered": true,
            "type": "module"
          },
          "defineEntity": {
            "id": "dashboard"
          },
          "compound": {
            "children": []
          }
        }
      ]
    }
  }
}
```

### Search List Dynamic Page: full-page OpenSearch list with search, filter tabs and paging

`search-list-dynamic-page` is a full-page list view of the generic UI using the SAP Fiori `ui5-dynamic-page` layout. Use it when you want a DynamicPage header (collapsible, with branding and action toolbar) combined with a paginated Fiori table. Columns, filters, actions and the create form are configured in `resourceDefinition.ui.listView` and `ui.createView`, as described in [List View Configuration](#list-view-configuration-for-generic-list-view-and-search-list-dynamic-page), [Create View Configuration](#create-view-configuration-the-create-and-edit-form-of-the-generic-ui) and [Field Definition Properties](#field-definition-properties-for-listview-detailview-and-createview-fields).

**Web component selector:** `search-list-dynamic-page`

**URL:** `/assets/platform-mesh-portal-ui-wc.js#search-list-dynamic-page`

#### Search List table, paging, filter tabs and create button

Key behaviour of `search-list-dynamic-page`:

- The table is rendered via `mfp-declarative-table`, with columns driven by `resourceDefinition.ui.listView.fields`.
- Pagination is page-based (`loadMode: pager`). The current page and limit are persisted as the `~page` / `~limit` Luigi node parameters (the default values `page=1` and `limit=20` are omitted). Invalid pages fall back to 1; supported limits are 5, 10, 20, 50, and 100, with 20 as the fallback. Changing the search query, filter tab, or page size resets the page to 1.
- Data is fetched directly via `OpenSearchService` against the OpenSearch API configured in `portalContext.openSearchApiUrl`.
- If `resourceDefinition.ui.listView.filters` is set, a tab strip is rendered above the table, one tab per filter entry. Each tab shows the item count in parentheses. The active tab is persisted as the `~tab=<slug>` node parameter in the URL. See [listView.filters](#listviewfilters-filter-tabs-above-the-list-table) for the full `filters` schema.
- If `resourceDefinition.ui.createView.fields` is set and the user has `create` permission, a **Create** button appears in the toolbar. It opens `pm-resource-form-modal`, a facade component wrapping `mfp-resource-form-dialog` from `@openmfp/ngx`.
- If `resourceDefinition.readyCondition` is set, a status-alert column is prepended to the table.

#### Search List search input and the ~q node parameter

`search-list-dynamic-page` renders a **search input** in the page header. The search fires only when the user presses **Enter** or clicks the search icon; it does not filter as-you-type. The current query is persisted as the `~q` node parameter; clearing the input and re-submitting removes it. On reload, the desanitised node parameter restores the input, including special characters. An empty or whitespace-only query is sent to OpenSearch as `q: "*"` (match all).

#### Search List error handling with pm-error-state

When a request of `search-list-dynamic-page` fails, the shared `pm-error-state` replaces the table. It renders `mfp-error-view` from `@openmfp/ngx`. The title, description, search input and filter tabs stay, because a search term that causes the error can only be corrected there. A retry button (`error-view-button-retry`) re-triggers the current list request; for an expired session (HTTP 401), a login button (`error-view-button-sign-in`) reloads the page instead. The `detail` of the response body is shown as the subtitle when the API sends one. If the user lacks `list` permission, a 403 error is shown without a retry button and without making a network call.

#### Sort Search List results with showSortSettings and columnSettings.sortable

> Sorting is supported only by the **Search List view** (`search-list-dynamic-page`). The regular list view (`generic-list-view`) does not support `showSortSettings`, `columnSettings.sortable`, the gear/dialog, the header sort menu, or the `~sort`/`~ascending`/`fields`/`sort`/`ascending` request parameters.

When `listView.showSortSettings: true` and sortable columns are configured:

- **Gear button** (`data-testid="search-list-sort-settings-button"`) opens the `mfp-declarative-table` sort settings dialog (`data-testid="generic-table-sort-settings-dialog"`). The dialog lists "Not Sorted" plus one entry per sortable column. Confirming a selection emits `sortChange`, which calls `applySort` and resets the page to 1. Cancelling or pressing Escape closes the dialog without changing the sort.
- **Column header menu**: the header cell of the currently sorted column gains `interactive` and `aria-haspopup="menu"`. Clicking it opens a small menu (`data-testid="generic-table-sort-menu"`) with "Sort Ascending" (`generic-table-sort-ascending`) and "Sort Descending" (`generic-table-sort-descending`) items. Selecting an item changes only the direction and resets the page.
- **Tab switch resets the sort**: switching filter tabs clears the applied sort, removes `~sort`/`~ascending` from the URL, and sends the next request without sort parameters.
- **URL parameters**: `~sort=<property>` and `~ascending=true|false` are written and read back on reload (deep link). An unrecognised sort property in `~sort` is silently ignored. `fields=<comma-joined-properties>` is included in every result and count request; it is omitted when none of the columns' properties are indexed for the resource or the index lookup fails.
- **`columnSettings.sortable`**: set to `true` on any `listView.fields` entry with a string `property` to include it as a sort option. The `readyCondition` column is always forced to `sortable: false` and cannot be sorted.

Sorting is server-side: the component sends `sort=<property>` and `ascending=true|false` as query parameters and never reorders rows locally.

Example Search List sort configuration:

```json
{
  "listView": {
    "showSortSettings": true,
    "fields": [
      {
        "label": "Name",
        "property": "metadata.name",
        "columnSettings": { "sortable": true }
      },
      {
        "label": "Namespace",
        "property": "metadata.namespace",
        "columnSettings": { "sortable": true }
      }
    ]
  }
}
```

#### Search List test IDs (data-testid)

`data-testid` values rendered by `search-list-dynamic-page`:

| `data-testid`                          | Element                                                | Notes                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `search-list-dynamic-page`             | Root `<ui5-dynamic-page>`                              |                                                                                                                            |
| `search-list-title`                    | Page title (expanded heading)                          |                                                                                                                            |
| `search-list-description`              | Page description paragraph (expanded heading)          |                                                                                                                            |
| `search-list-snapped-title`            | Page title (snapped/collapsed heading)                 |                                                                                                                            |
| `search-list-snapped-description`      | Page description paragraph (snapped/collapsed heading) |                                                                                                                            |
| `search-list-actions-toolbar`          | Toolbar in the title area                              |                                                                                                                            |
| `search-list-create-button`            | Create toolbar button                                  | Only rendered when `createView.fields` is set and user has `create` permission                                             |
| `search-list-action-{action.property}` | Each action rendered via `mfp-resource-field`          | Dynamic — one per entry in `listView.actions`; the button inside gets `{action.property}-button` from the library          |
| `search-list-search-input`             | Search input field                                     |                                                                                                                            |
| `search-list-search-icon`              | Search submit icon (click or Enter)                    |                                                                                                                            |
| `search-list-clear-icon`               | Clear search icon                                      | Hidden when input is empty                                                                                                 |
| `search-list-tab-container`            | Filter tab strip                                       | Only rendered when `listView.filters` is set                                                                               |
| `search-list-tab-{i}`                  | Individual filter tab at index `i`                     | Dynamic — `i` is 0-based                                                                                                   |
| `search-list-error-state`              | `pm-error-state` shown instead of the table            | Only rendered when a request fails                                                                                         |
| `search-list-table`                    | `mfp-declarative-table`                                | Internal table elements use `generic-table-*` test IDs from `@openmfp/ngx`                                                 |
| `search-list-create-modal`             | `pm-resource-form-modal`                               | The facade wraps `mfp-resource-form-dialog` from `@openmfp/ngx`; internal dialog elements use `create-resource-*` test IDs |

#### Minimal node configuration for search-list-dynamic-page

```json
{
  "url": "/assets/platform-mesh-portal-ui-wc.js#search-list-dynamic-page",
  "webcomponent": { "selfRegistered": true, "type": "module" },
  "context": {
    "resourceDefinition": {
      "apiGroup": "example.io",
      "version": "v1alpha1",
      "entityCollection": "widgets",
      "entity": "Widget",
      "scope": "Namespaced",
      "ui": {
        "listView": {
          "fields": [
            { "property": "metadata.name", "label": "Name" },
            { "property": "spec.description", "label": "Description" }
          ]
        },
        "detailView": { "fields": [] }
      }
    }
  }
}
```

### Configure a node to use generic-detail-view

To use the generic detail view, update the node's `content-configuration` in these steps:

1. Set the node properties:
   - `"url": "/assets/platform-mesh-portal-ui-wc.js#generic-detail-view"`: points to the web component.
   - `"webcomponent": {"selfRegistered": true, "type": "module"}`: tells Luigi to register the web component.
2. Place the detail node below the list node's entity by setting its `entityType`, for example `"entityType": "main.account"`, where `account` is the `defineEntity` id of the list node's child. `generic-detail-view` then inherits `context.resourceDefinition` from the list node through Luigi context inheritance. See [Example: Dashboard node for an Account with generic-detail-view](#example-dashboard-node-for-an-account-with-generic-detail-view).
3. If the detail node is not a child of a `generic-list-view` node, add `context.resourceDefinition` with `ui.detailView` yourself. See [Example: context.resourceDefinition for an independent generic-detail-view node](#example-contextresourcedefinition-for-an-independent-generic-detail-view-node).

#### Example: Dashboard node for an Account with generic-detail-view

This content configuration adds a Dashboard node that renders an Account with the `generic-detail-view` web component of the generic UI. Because its `entityType` is `main.account`, it is placed below the account entity of the Accounts list node and inherits the context data automatically via Luigi:

```json
{
  "name": "overview",
  "luigiConfigFragment": {
    "data": {
      "nodes": [
        {
          "entityType": "main.account",
          "pathSegment": "dashboard",
          "label": "Dashboard",
          "url": "/assets/platform-mesh-portal-ui-wc.js#generic-detail-view",
          "webcomponent": {
            "selfRegistered": true,
            "type": "module"
          },
          "defineEntity": {
            "id": "dashboard"
          },
          "compound": {
            "children": []
          }
        }
      ]
    }
  }
}
```

#### Example: context.resourceDefinition for an independent generic-detail-view node

If the `generic-detail-view` node is not a child of a `generic-list-view` node, add `context.resourceDefinition` yourself:

```json
{
  "context": {
    "resourceDefinition": {
      "apiGroup": "core_platform_mesh_io",
      "version": "v1alpha1",
      "entityCollection": "Accounts",
      "entity": "Account",
      "scope": "Cluster",
      "namespace": null,
      "ui": {
        "logoUrl": "https://www.kcp.io/icons/logo.svg",
        "detailView": {
          "resourceTitle": {
            "property": "spec.displayName"
          },
          "resourceDescription": {
            "property": "spec.description"
          },
          "showDownloadKubeconfig": true,
          "fields": [
            {
              "label": "Description",
              "property": "spec.description"
            },
            {
              "label": "Display Name",
              "property": "spec.displayName"
            }
          ]
        }
      }
    }
  }
}
```

## Default generic UI behaviour when listView, detailView or createView is missing

If neither `"detailView"` nor `"listView"` is provided in `context.resourceDefinition.ui`, the generic UI components use their default values. If no `"createView"` is provided, resources cannot be created.

## Get help with the generic UI components

For issues or questions about the generic UI components, please refer to the [project documentation and community resources](https://openmfp.org/docs/community).
