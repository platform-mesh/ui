import { selectedRoles } from '../../../utils/selected-roles';
import { ConfirmationMessagesService } from '../../services/confirmation-messages/confirmation-messages.service';
import {
  ConfirmationDialogDecision,
  ConfirmationService,
} from '../../services/notification/confirmation.service';
import {
  ERROR_CHANGING_MEMBERS_ROLE,
  ERROR_MUST_HAVE_AT_LEAST_ONE_OWNER,
  ERROR_MUST_HAVE_AT_LEAST_ONE_ROLE,
  SUCCESS_CHANGING_MEMBERS_ROLE,
} from './string-variables';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CombinedGraphQLErrors } from '@apollo/client';
import {
  DynamicPage,
  DynamicPageHeader,
  DynamicPageTitle,
  IllustratedMessage,
} from '@fundamental-ngx/ui5-webcomponents-fiori';
import { Avatar } from '@fundamental-ngx/ui5-webcomponents/avatar';
import { BusyIndicator } from '@fundamental-ngx/ui5-webcomponents/busy-indicator';
import { Button } from '@fundamental-ngx/ui5-webcomponents/button';
import { Icon } from '@fundamental-ngx/ui5-webcomponents/icon';
import { Input } from '@fundamental-ngx/ui5-webcomponents/input';
import { Label } from '@fundamental-ngx/ui5-webcomponents/label';
import { Menu } from '@fundamental-ngx/ui5-webcomponents/menu';
import { MenuItem } from '@fundamental-ngx/ui5-webcomponents/menu-item';
import { MultiComboBox } from '@fundamental-ngx/ui5-webcomponents/multi-combo-box';
import { MultiComboBoxItem } from '@fundamental-ngx/ui5-webcomponents/multi-combo-box-item';
import { Option } from '@fundamental-ngx/ui5-webcomponents/option';
import { Select } from '@fundamental-ngx/ui5-webcomponents/select';
import { Table } from '@fundamental-ngx/ui5-webcomponents/table';
import { TableCell } from '@fundamental-ngx/ui5-webcomponents/table-cell';
import { TableHeaderCell } from '@fundamental-ngx/ui5-webcomponents/table-header-cell';
import { TableHeaderRow } from '@fundamental-ngx/ui5-webcomponents/table-header-row';
import { TableRow } from '@fundamental-ngx/ui5-webcomponents/table-row';
import { Title } from '@fundamental-ngx/ui5-webcomponents/title';
import { Toolbar } from '@fundamental-ngx/ui5-webcomponents/toolbar';
import { ToolbarButton } from '@fundamental-ngx/ui5-webcomponents/toolbar-button';
import {
  ClaimEntityService,
  AvatarComponent as IAMAvatarComponent,
  IamLuigiContextService,
  LuigiClient,
  Member,
  MemberService,
  NodeContext,
  NotificationService,
  Role,
  RoutingService,
  SortByInput,
  SortDirection,
  User,
  UserConnection,
  UserSortField,
  UserUtils,
} from '@platform-mesh/iam-lib';
import { finalize, forkJoin } from 'rxjs';

export interface AddMembersData {
  error?: string;
  addedMembers?: User[];
}

@Component({
  selector: 'app-members-page',
  imports: [
    DynamicPage,
    DynamicPageTitle,
    DynamicPageHeader,
    Toolbar,
    ToolbarButton,
    Title,
    Button,
    Table,
    TableHeaderRow,
    TableHeaderCell,
    TableRow,
    TableCell,
    Avatar,
    IAMAvatarComponent,
    IllustratedMessage,
    BusyIndicator,
    Input,
    Icon,
    Label,
    Menu,
    MenuItem,
    MultiComboBox,
    MultiComboBoxItem,
    Select,
    Option,
  ],
  templateUrl: './members-page.component.html',
  styleUrl: './members-page.component.scss',
  providers: [ConfirmationService, ConfirmationMessagesService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MembersPageComponent implements OnInit {
  private memberService = inject(MemberService);
  private notificationService = inject(NotificationService);
  private confirmationService = inject(ConfirmationService);
  private luigiClient = inject(LuigiClient);
  private luigiContextService = inject(IamLuigiContextService);
  private claimEntityService = inject(ClaimEntityService);
  private confirmationMessagesService = inject(ConfirmationMessagesService);
  private routingService = inject(RoutingService);

  public scopeDisplayName?: string;
  public currentEntity?: string;
  public iamClaimEntityUrl?: string;
  private lockView = false;
  protected readonly selectedRoles = selectedRoles;

  members = signal<Member[]>([]);
  ownersCount = signal<number>(0);
  rolesForEntity = signal<Role[]>([]);
  totalItems = signal<number>(10);
  searchTerm = '';
  selectedFilterRoleIds: string[] = [];
  sortBy: SortByInput = {
    field: UserSortField.lastName,
    direction: SortDirection.asc,
  };
  userSortMenuOpen = signal(false);
  itemsPerPage = 10;
  currentPage = 1;
  itemsPerPageOptions: number[] = [5, 10, 15];
  isLoading = signal<boolean>(true);
  /**
   * Becomes `true` when the `users` GraphQL query fails with an error whose
   * message is exactly `"unauthorized"` (case-insensitive).
   *
   * While `true` the page renders an illustrated "You are not authorized to
   * access this content." message and hides the Add button and Search field.
   * It is reset to `false` at the start of every `readMembers()` call.
   */
  isUnauthorized = signal<boolean>(false);

  context!: NodeContext;
  currentUserId!: string;
  currentUser: Member | undefined;
  currentUserIsOwner = signal<boolean>(false);

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalItems() / this.itemsPerPage));
  }

  /** Page buttons for the pager: at most 9 slots, `'ellipsis'` marks a gap. */
  get pageButtons(): (number | 'ellipsis')[] {
    const total = this.totalPages;
    const current = this.currentPage;
    if (total <= 9) return Array.from({ length: total }, (_, i) => i + 1);

    // [1] [leftSlot] [w1..w5] [rightSlot] [N]; the 5-page window is centred on
    // `current` and clamped to [2 … N-1].
    const w1 = Math.min(Math.max(current - 2, 2), total - 5);
    const w5 = w1 + 4;
    const middle = [w1, w1 + 1, w1 + 2, w1 + 3, w5];

    if (w1 === 2) {
      return [
        1,
        ...middle,
        w5 + 1,
        w5 === total - 1 ? total - 1 : 'ellipsis',
        total,
      ];
    }
    if (w5 === total - 1) {
      return [1, w1 - 1 === 2 ? 2 : 'ellipsis', w1 - 1, ...middle, total];
    }
    return [1, 'ellipsis', ...middle, 'ellipsis', total];
  }

  async ngOnInit() {
    this.context = await this.luigiContextService.getContextAsync();
    this.currentEntity = this.context.entityName;
    this.iamClaimEntityUrl = this.context.portalContext.iamClaimEntityUrl;
    this.scopeDisplayName = this.context.entityId;

    this.memberService.me().subscribe({
      next: (user) => {
        this.currentUserId = user?.userId || '';
      },
    });

    this.memberService.roles().subscribe({
      next: (roles) => {
        this.rolesForEntity.set(roles || []);
      },
    });

    this.readCurrentUserIsOwner();
    this.readMembers();
  }

  navigateToUserProfile(userId: string): void {
    const searchItemLink = {
      displayName: userId,
      link: {
        url: `/users/${userId}/overview`,
        external: false,
      },
    };
    this.routingService.openLink(searchItemLink);
  }

  isCurrentUser(member: Member): boolean {
    return member.user && this.currentUserId === member.user.userId;
  }

  /** The only direct owner of the resource, whose owner role must not be removed. */
  isLastOwner(member: Member): boolean {
    return (
      this.ownersCount() <= 1 && member.roles.some((r) => r.id === 'owner')
    );
  }

  /**
   * Whether the current user may remove another member. Removing a member deletes
   * all of their direct roles, so removing the last direct owner would leave the
   * resource without one; that row is not offered the Remove button. Only owners
   * (direct or inherited) can remove members.
   */
  canRemove(member: Member): boolean {
    return (
      !this.isCurrentUser(member) &&
      this.currentUserIsOwner() &&
      !this.isLastOwner(member)
    );
  }

  /**
   * Whether the current user can leave through the Leave button. Leaving removes
   * the user's direct role tuples; an owner only through a parent account keeps
   * `owner from parent` afterwards, so leaving would not actually remove their
   * access. Such a user (owner by `myRoles` but without a direct owner role on
   * their own row) is not offered Leave. The last direct owner is also excluded.
   */
  canLeave(member: Member): boolean {
    const hasDirectOwnerRole = member.roles.some((r) => r.id === 'owner');
    const isInheritedOnlyOwner =
      this.currentUserIsOwner() && !hasDirectOwnerRole;
    return (
      this.isCurrentUser(member) &&
      !this.isLastOwner(member) &&
      !isInheritedOnlyOwner
    );
  }

  getUserNameOrId(member: Member): string {
    const postFix = this.isCurrentUser(member) ? ` (${$localize`You`})` : '';
    const userName = UserUtils.getNameOrId(member.user);
    return `${userName}${postFix}`;
  }

  /**
   * Role IDs per member for the combobox `[selectedValues]`. The arrays stay the same until
   * the members change, so change detection doesn't write the saved roles back over a
   * selection that is still being saved.
   */
  private readonly selectedRoleValues = computed(
    () => new Map(this.members().map((m) => [m, m.roles.map((r) => r.id)])),
  );

  /** Role IDs assigned to the member, for the combobox `[selectedValues]`. */
  getSelectedRoleValues(member: Member): string[] {
    return this.selectedRoleValues().get(member) ?? [];
  }

  /**
   * Fetches the current page of members from the GraphQL API.
   *
   * Always resets `isUnauthorized` to `false` before issuing the request so
   * that a subsequent successful load clears any prior error state.
   *
   * On error, uses Apollo Client v4's `CombinedGraphQLErrors.is()` to
   * distinguish GraphQL-level errors from network failures. When the error
   * list contains an entry whose `message` is `"unauthorized"` (matched
   * case-insensitively), `isUnauthorized` is set to `true` and the template
   * renders the illustrated authorization-error state rather than the normal
   * empty-state or busy indicator.
   */
  readMembers(): void {
    this.isUnauthorized.set(false);
    this.memberService
      .users({
        page: { page: this.currentPage, limit: this.itemsPerPage },
        roleFilters: this.selectedFilterRoleIds,
        sortBy: this.sortBy,
      })
      .subscribe({
        next: (members: UserConnection | undefined) => {
          this.isLoading.set(false);
          if (!members) {
            return;
          }

          this.members.set(members.users);
          this.ownersCount.set(members.ownersCount ?? 0);
          this.totalItems.set(members.pageInfo.totalCount || 0);
          this.currentUser = (members.users || []).find(
            (m) => m.user.userId === this.currentUserId,
          );
        },
        error: (error: unknown) => {
          this.isLoading.set(false);
          if (
            CombinedGraphQLErrors.is(error) &&
            error.errors.some(
              (e) => e.message?.toLowerCase() === 'unauthorized',
            )
          ) {
            this.isUnauthorized.set(true);
          }
        },
      });
  }

  /**
   * Owner status comes from `myRoles`, which also includes roles inherited from
   * parent resources and does not depend on the page, filter or sort. It is read
   * once on load and again only after a change to the current user's own roles.
   */
  private readCurrentUserIsOwner(): void {
    this.memberService.myRoles().subscribe({
      next: (roles) => {
        this.currentUserIsOwner.set(!!roles?.some((r) => r.id === 'owner'));
      },
      error: () => {
        this.currentUserIsOwner.set(false);
      },
    });
  }

  openAddMembersDialog(): void {
    void this.luigiClient
      .linkManager()
      .fromParent()
      .openAsModal('add-members', {
        title: $localize`Add Members`,
        width: '60rem',
        height: '40rem',
      });
  }

  openRemoveMemberDialog(member: Member): void {
    this.confirmationService
      .showRemoveMemberDialog(member.user)
      .then((confirmation) => {
        if (confirmation !== ConfirmationDialogDecision.CONFIRMED) return;

        const removals$ = member.roles.map((role) =>
          this.memberService.removeRole(member.user.userId, role.id),
        );

        forkJoin(removals$)
          .pipe(
            finalize(() => {
              this.readMembers();
            }),
          )
          .subscribe({
            next: () => {
              this.removeMemberSuccessNotification(member.user);
            },
            error: (error: Error) => {
              this.removeMemberErrorNotification(error);
            },
          });
      })
      .catch((error: Error) => {
        this.removeMemberErrorNotification(error);
      });
  }

  openLeaveDialog(): void {
    this.confirmationService
      .showLeaveScopeDialog()
      .then((confirmation) => {
        if (confirmation !== ConfirmationDialogDecision.CONFIRMED) return;

        const removals$ = (this.currentUser?.roles ?? []).map((role) =>
          this.memberService.removeRole(this.currentUserId, role.id),
        );

        forkJoin(removals$).subscribe({
          next: () => {
            this.leaveSuccessNotification();
            this.readCurrentUserIsOwner();
            this.readMembers();
          },
          error: (error: Error) => {
            this.leaveErrorNotification(error);
          },
        });
      })
      .catch((error: Error) => {
        this.leaveErrorNotification(error);
      });
  }

  private removeMemberSuccessNotification(user: User): void {
    this.notificationService.openSuccessToast(
      UserUtils.getNameOrId(user) +
        $localize` has been removed from the ${this.currentEntity}.`,
    );
  }

  private removeMemberErrorNotification(reason: Error): void {
    this.notificationService.openErrorStrip(
      $localize`Could not remove user from ${this.currentEntity}. Reason: ` +
        reason.toString(),
    );
  }

  private leaveSuccessNotification(): void {
    this.notificationService.openSuccessToast(
      $localize`You have left the ${this.currentEntity} ` +
        `${this.scopeDisplayName}.`,
    );
  }

  private leaveErrorNotification(reason: Error): void {
    this.notificationService.openErrorStrip(
      $localize`Could not leave ${this.currentEntity}. Reason: ` +
        reason.toString(),
    );
  }

  /** Re-renders the members so the role comboboxes show the saved roles again. */
  private restoreRoleSelection(): void {
    this.members.set([...this.members()]);
  }

  public saveMember(selectedItems: Role[], member: Member): void {
    const sortByRoleTechnicalName = (a: Role, b: Role) =>
      a.id?.localeCompare(b.id, 'en');
    const selectedSortedRoles = [...selectedItems].sort(
      sortByRoleTechnicalName,
    );
    const memberSortedRoles = [...member.roles].sort(sortByRoleTechnicalName);

    if (
      JSON.stringify(selectedSortedRoles) === JSON.stringify(memberSortedRoles)
    ) {
      return;
    }

    if (selectedItems.length === 0) {
      this.notificationService.openErrorStrip(
        ERROR_MUST_HAVE_AT_LEAST_ONE_ROLE,
      );
      this.restoreRoleSelection();
      return;
    }

    const ownerRoleRemains = selectedItems.find((role) => role.id === 'owner');

    if (
      this.isCurrentUser(member) &&
      !ownerRoleRemains &&
      this.ownersCount() === 1
    ) {
      this.notificationService.openErrorStrip(
        ERROR_MUST_HAVE_AT_LEAST_ONE_OWNER,
      );
      this.restoreRoleSelection();
      return;
    }

    if (this.lockView) {
      return;
    }
    this.lockView = true;

    if (selectedItems.length < member.roles.length) {
      member.roles.forEach((role) => {
        const includedInSelection = selectedItems
          .map((r) => r.id)
          .includes(role.id);

        if (!includedInSelection) {
          this.memberService
            .removeRole(member.user.userId, role.id)
            .pipe(finalize(() => (this.lockView = false)))
            .subscribe({
              next: () => {
                if (member.user.userId === this.currentUserId) {
                  this.readCurrentUserIsOwner();
                }
                this.readMembers();
              },
              error: (error: Error) => {
                this.removeMemberErrorNotification(error);
              },
            });
        }
      });
    } else {
      this.memberService
        .assignRolesToUser({
          changes: [
            {
              userId: member.user.userId,
              roles: selectedItems.map((r) => r.id),
            },
          ],
        })
        .pipe(finalize(() => (this.lockView = false)))
        .subscribe({
          next: () => {
            if (member.user.userId === this.currentUserId) {
              this.luigiClient.clearFrameCache();
              this.readCurrentUserIsOwner();
            }
            this.notificationService.openSuccessToast(
              SUCCESS_CHANGING_MEMBERS_ROLE,
            );
            this.readMembers();
          },
          error: (error) => {
            console.error(error);
            this.notificationService.openErrorStrip(
              ERROR_CHANGING_MEMBERS_ROLE,
            );
            this.readMembers();
          },
        });
    }
  }

  newPageClicked(pageNumber: number): void {
    this.currentPage = pageNumber;
    this.readMembers();
  }

  public emailUser(user: User): void {
    window.location.href = `mailto:${user.email}`;
  }

  public callUserViaTeams(user: User, withVideo = false): void {
    const url = `msteams:/l/call/0/0?users=${user.email}&withVideo=${String(
      withVideo,
    )}`;
    MembersPageComponent.openNewWindow(url);
  }

  public chatWithUserViaTeams(user: User): void {
    const url = `msteams:/l/chat/0/0?users=${user.email}`;
    MembersPageComponent.openNewWindow(url);
  }

  private static openNewWindow(url: string): void {
    window.open(url, '_blank');
  }

  itemsPerPageChange(value: number): void {
    this.itemsPerPage = value;
    this.newPageClicked(1);
  }

  claim(): void {
    this.claimEntityService.claim();
  }

  onSearchSubmit(searchTerm = ''): void {
    this.currentPage = 1;
    this.searchTerm = searchTerm.trim();
    this.readMembers();
  }

  onRolesFilterChange(ui5Event: CustomEvent): void {
    this.currentPage = 1;
    const { items } = ui5Event.detail as { items: { value?: string }[] };
    this.selectedFilterRoleIds = items.map((item) => item.value ?? '');
    this.readMembers();
  }

  // TODO: both sort menu items sort by userId desc; the selected direction is ignored.
  sortChange(): void {
    this.sortBy = {
      field: UserSortField.userId,
      direction: SortDirection.desc,
    };
    this.readMembers();
  }

  noFiltersApplied(): boolean {
    return this.selectedFilterRoleIds.length === 0 && !this.searchTerm;
  }

  isFilterRoleSelected(role: Role): boolean {
    return this.selectedFilterRoleIds.includes(role.id);
  }
}
