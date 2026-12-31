import { ConfirmationMessagesService } from '../../services/confirmation-messages/confirmation-messages.service';
import {
  ConfirmationDialogDecision,
  ConfirmationService,
} from '../../services/notification/confirmation.service';
import { MembersPageComponent } from './members-page.component';
import {
  ERROR_CHANGING_MEMBERS_ROLE,
  ERROR_MUST_HAVE_AT_LEAST_ONE_OWNER,
  ERROR_MUST_HAVE_AT_LEAST_ONE_ROLE,
  SUCCESS_CHANGING_MEMBERS_ROLE,
} from './string-variables';
import { TestBed } from '@angular/core/testing';
import { CombinedGraphQLErrors } from '@apollo/client';
import {
  ClaimEntityService,
  IamLuigiContextService,
  LuigiClient,
  Member,
  MemberService,
  NotificationService,
  Role,
  RoutingService,
  SortDirection,
  User,
  UserConnection,
  UserSortField,
} from '@platform-mesh/iam-lib';
import { Observable, of, throwError } from 'rxjs';
import { MockedObject } from 'vitest';

const errorObservable = (msg = 'fail') =>
  new Observable<never>((s) => {
    s.error(new Error(msg));
  });

describe('MembersPageComponent', () => {
  let component: MembersPageComponent;
  let memberService: MockedObject<MemberService>;
  let notificationService: MockedObject<NotificationService>;
  let confirmationService: MockedObject<ConfirmationService>;
  let luigiClient: MockedObject<LuigiClient>;
  let luigiContextService: MockedObject<IamLuigiContextService>;
  let claimEntityService: MockedObject<ClaimEntityService>;
  let routingService: MockedObject<RoutingService>;

  const mockRoles: Role[] = [
    { id: 'owner', displayName: 'Owner' } as Role,
    { id: 'member', displayName: 'Member' } as Role,
    { id: 'viewer', displayName: 'Viewer' } as Role,
  ];

  const mockUser: User = {
    userId: 'user-123',
    email: 'test@example.com',
    firstName: 'John',
    lastName: 'Doe',
  } as User;

  const mockMember: Member = {
    user: mockUser,
    roles: [mockRoles[0], mockRoles[1]],
  } as Member;

  const mockUserConnection: UserConnection = {
    users: [mockMember],
    ownersCount: 1,
    pageInfo: { totalCount: 1 },
  };

  const mockContext = {
    entityName: 'project',
    entityId: 'my-project',
    portalContext: { iamClaimEntityUrl: 'http://claim' },
  };

  beforeEach(async () => {
    memberService = {
      me: vi.fn().mockReturnValue(of(mockUser)),
      roles: vi.fn().mockReturnValue(of(mockRoles)),
      myRoles: vi.fn().mockReturnValue(of([mockRoles[0], mockRoles[1]])),
      users: vi.fn().mockReturnValue(of(mockUserConnection)),
      removeRole: vi.fn().mockReturnValue(of({})),
      assignRolesToUser: vi.fn().mockReturnValue(of({})),
    } as unknown as MockedObject<MemberService>;

    notificationService = {
      openErrorStrip: vi.fn(),
      openSuccessToast: vi.fn(),
    } as unknown as MockedObject<NotificationService>;

    confirmationService = {
      showRemoveMemberDialog: vi
        .fn()
        .mockResolvedValue(ConfirmationDialogDecision.CONFIRMED),
      showLeaveScopeDialog: vi
        .fn()
        .mockResolvedValue(ConfirmationDialogDecision.CONFIRMED),
    } as unknown as MockedObject<ConfirmationService>;

    luigiClient = {
      linkManager: vi.fn().mockReturnValue({
        fromParent: vi.fn().mockReturnValue({
          openAsModal: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      clearFrameCache: vi.fn(),
    } as unknown as MockedObject<LuigiClient>;

    luigiContextService = {
      getContextAsync: vi.fn().mockResolvedValue(mockContext),
    } as unknown as MockedObject<IamLuigiContextService>;

    claimEntityService = {
      claim: vi.fn(),
    } as unknown as MockedObject<ClaimEntityService>;

    routingService = {
      openLink: vi.fn(),
    } as unknown as MockedObject<RoutingService>;

    await TestBed.configureTestingModule({
      imports: [MembersPageComponent],
      providers: [
        { provide: MemberService, useValue: memberService },
        { provide: NotificationService, useValue: notificationService },
        { provide: LuigiClient, useValue: luigiClient },
        { provide: IamLuigiContextService, useValue: luigiContextService },
        { provide: ClaimEntityService, useValue: claimEntityService },
        { provide: RoutingService, useValue: routingService },
      ],
    })
      .overrideComponent(MembersPageComponent, {
        set: {
          providers: [
            { provide: ConfirmationService, useValue: confirmationService },
            {
              provide: ConfirmationMessagesService,
              useValue: {
                getAddedMembersMessage: vi.fn().mockReturnValue('added'),
              },
            },
          ],
        },
      })
      .compileComponents();

    const fixture = TestBed.createComponent(MembersPageComponent);
    component = fixture.componentInstance;
    await component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('ngOnInit', () => {
    it('sets context fields', () => {
      expect(component.currentEntity).toBe('project');
      expect(component.scopeDisplayName).toBe('my-project');
    });

    it('loads roles for entity', () => {
      expect(component.rolesForEntity()).toEqual(mockRoles);
    });

    it('loads members', () => {
      expect(component.members()).toEqual([mockMember]);
    });

    it('sets ownersCount', () => {
      expect(component.ownersCount()).toBe(1);
    });

    it('sets currentUser', () => {
      expect(component.currentUser).toEqual(mockMember);
    });

    it('reads owner status from myRoles, independent of the member page', async () => {
      memberService.myRoles.mockReturnValue(of([mockRoles[0]]));
      memberService.users.mockReturnValue(
        of({
          ...mockUserConnection,
          users: [{ user: { userId: 'other' }, roles: [mockRoles[1]] }],
        } as unknown as UserConnection),
      );

      await component.ngOnInit();

      expect(component.currentUser).toBeUndefined();
      expect(component.currentUserIsOwner()).toBe(true);
    });

    it('reads owner status once, not on every readMembers call', async () => {
      await component.ngOnInit();
      memberService.myRoles.mockClear();
      component.readMembers();
      expect(memberService.myRoles).not.toHaveBeenCalled();
    });

    it('sets currentUserIsOwner to false when myRoles has no owner role', async () => {
      memberService.myRoles.mockReturnValue(of([mockRoles[1]]));
      await component.ngOnInit();
      expect(component.currentUserIsOwner()).toBe(false);
    });

    it('sets currentUserIsOwner to false when myRoles fails', async () => {
      memberService.myRoles.mockReturnValue(
        throwError(() => new Error('unauthorized')),
      );
      await component.ngOnInit();
      expect(component.currentUserIsOwner()).toBe(false);
    });
  });

  describe('isCurrentUser', () => {
    it('returns true when userId matches', () => {
      expect(component.isCurrentUser(mockMember)).toBe(true);
    });

    it('returns false when userId does not match', () => {
      const other = {
        user: { userId: 'other' },
        roles: [],
      } as unknown as Member;
      expect(component.isCurrentUser(other)).toBe(false);
    });
  });

  describe('isLastOwner', () => {
    const owner = { user: mockUser, roles: [mockRoles[0]] } as Member;
    const nonOwner = { user: mockUser, roles: [mockRoles[1]] } as Member;

    it('is true for an owner when there is a single owner', () => {
      component.ownersCount.set(1);
      expect(component.isLastOwner(owner)).toBe(true);
    });

    it('is false for an owner when there are several owners', () => {
      component.ownersCount.set(2);
      expect(component.isLastOwner(owner)).toBe(false);
    });

    it('is false for a member without the owner role, even without owners', () => {
      component.ownersCount.set(0);
      expect(component.isLastOwner(nonOwner)).toBe(false);
    });
  });

  describe('canLeave', () => {
    const directOwner = { user: mockUser, roles: [mockRoles[0]] } as Member;
    const directMember = { user: mockUser, roles: [mockRoles[1]] } as Member;

    it('is true for a direct owner when there are other owners', () => {
      component.ownersCount.set(2);
      component.currentUserIsOwner.set(true);
      expect(component.canLeave(directOwner)).toBe(true);
    });

    it('is false for the last direct owner', () => {
      component.ownersCount.set(1);
      component.currentUserIsOwner.set(true);
      expect(component.canLeave(directOwner)).toBe(false);
    });

    it('is false for an owner only inherited from a parent', () => {
      component.ownersCount.set(0);
      component.currentUserIsOwner.set(true);
      expect(component.canLeave(directMember)).toBe(false);
    });

    it('is false for another user row', () => {
      const other = {
        user: { userId: 'other' },
        roles: [mockRoles[0]],
      } as Member;
      component.ownersCount.set(2);
      component.currentUserIsOwner.set(true);
      expect(component.canLeave(other)).toBe(false);
    });
  });

  describe('canRemove', () => {
    const otherOwner = {
      user: { userId: 'other' },
      roles: [mockRoles[0]],
    } as Member;
    const otherMember = {
      user: { userId: 'other' },
      roles: [mockRoles[1]],
    } as Member;

    it('is true when an owner removes another member', () => {
      component.ownersCount.set(2);
      component.currentUserIsOwner.set(true);
      expect(component.canRemove(otherMember)).toBe(true);
    });

    it('is false for the last direct owner', () => {
      component.ownersCount.set(1);
      component.currentUserIsOwner.set(true);
      expect(component.canRemove(otherOwner)).toBe(false);
    });

    it('is false when the current user is not an owner', () => {
      component.ownersCount.set(2);
      component.currentUserIsOwner.set(false);
      expect(component.canRemove(otherMember)).toBe(false);
    });

    it('is false for the current user own row', () => {
      const ownRow = { user: mockUser, roles: [mockRoles[1]] } as Member;
      component.ownersCount.set(2);
      component.currentUserIsOwner.set(true);
      expect(component.canRemove(ownRow)).toBe(false);
    });
  });

  describe('openRemoveMemberDialog', () => {
    it('calls removeRole for each role and refreshes on confirm', () => {
      let thenCallback:
        ((decision: ConfirmationDialogDecision) => void) | undefined;
      confirmationService.showRemoveMemberDialog.mockReturnValue({
        then: (cb: (decision: ConfirmationDialogDecision) => void) => {
          thenCallback = cb;
          return { catch: vi.fn() };
        },
      } as unknown as Promise<ConfirmationDialogDecision>);
      component.openRemoveMemberDialog(mockMember);
      thenCallback!(ConfirmationDialogDecision.CONFIRMED);
      expect(memberService.removeRole).toHaveBeenCalledWith(
        'user-123',
        'owner',
      );
      expect(memberService.removeRole).toHaveBeenCalledWith(
        'user-123',
        'member',
      );
      expect(notificationService.openSuccessToast).toHaveBeenCalled();
    });

    it('does nothing when dismissed', () => {
      let thenCallback:
        ((decision: ConfirmationDialogDecision) => void) | undefined;
      confirmationService.showRemoveMemberDialog.mockReturnValue({
        then: (cb: (decision: ConfirmationDialogDecision) => void) => {
          thenCallback = cb;
          return { catch: vi.fn() };
        },
      } as unknown as Promise<ConfirmationDialogDecision>);
      component.openRemoveMemberDialog(mockMember);
      thenCallback!(ConfirmationDialogDecision.DISMISSED);
      expect(memberService.removeRole).not.toHaveBeenCalled();
    });

    it('shows error when removeRole fails', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      memberService.removeRole.mockReturnValue(errorObservable());
      let thenCallback:
        ((decision: ConfirmationDialogDecision) => void) | undefined;
      confirmationService.showRemoveMemberDialog.mockReturnValue({
        then: (cb: (decision: ConfirmationDialogDecision) => void) => {
          thenCallback = cb;
          return { catch: vi.fn() };
        },
      } as unknown as Promise<ConfirmationDialogDecision>);
      component.openRemoveMemberDialog(mockMember);
      thenCallback!(ConfirmationDialogDecision.CONFIRMED);
      expect(notificationService.openErrorStrip).toHaveBeenCalled();
    });
  });

  describe('openLeaveDialog', () => {
    it('calls removeRole for each role on confirm', () => {
      let thenCallback:
        ((decision: ConfirmationDialogDecision) => void) | undefined;
      confirmationService.showLeaveScopeDialog.mockReturnValue({
        then: (cb: (decision: ConfirmationDialogDecision) => void) => {
          thenCallback = cb;
          return { catch: vi.fn() };
        },
      } as unknown as Promise<ConfirmationDialogDecision>);
      component.openLeaveDialog();
      thenCallback!(ConfirmationDialogDecision.CONFIRMED);
      expect(memberService.removeRole).toHaveBeenCalledTimes(2);
    });

    it('does nothing when dismissed', () => {
      let thenCallback:
        ((decision: ConfirmationDialogDecision) => void) | undefined;
      confirmationService.showLeaveScopeDialog.mockReturnValue({
        then: (cb: (decision: ConfirmationDialogDecision) => void) => {
          thenCallback = cb;
          return { catch: vi.fn() };
        },
      } as unknown as Promise<ConfirmationDialogDecision>);
      component.openLeaveDialog();
      thenCallback!(ConfirmationDialogDecision.DISMISSED);
      expect(memberService.removeRole).not.toHaveBeenCalled();
    });
  });

  describe('saveMember', () => {
    beforeEach(() => {
      component['lockView'] = false;
    });

    it('does nothing when selection is unchanged', () => {
      const roles: Role[] = [mockRoles[0], mockRoles[1]];
      component.saveMember(roles, mockMember);
      expect(memberService.removeRole).not.toHaveBeenCalled();
      expect(memberService.assignRolesToUser).not.toHaveBeenCalled();
    });

    it('shows error and restores the roles when no roles selected', () => {
      const savedRoles = [...mockMember.roles];
      const setMembers = vi.spyOn(component.members, 'set');
      component.saveMember([], mockMember);

      expect(notificationService.openErrorStrip).toHaveBeenCalledWith(
        ERROR_MUST_HAVE_AT_LEAST_ONE_ROLE,
      );
      expect(setMembers).toHaveBeenCalled();
      expect(mockMember.roles).toEqual(savedRoles);
      expect(memberService.removeRole).not.toHaveBeenCalled();
      expect(memberService.assignRolesToUser).not.toHaveBeenCalled();
    });

    it('shows error and restores the roles when current user tries to remove only owner', () => {
      const ownerOnlyMember: Member = {
        user: mockUser,
        roles: [mockRoles[0]],
      } as Member;
      const setMembers = vi.spyOn(component.members, 'set');
      const roles: Role[] = [mockRoles[1]];
      component.saveMember(roles, ownerOnlyMember);
      expect(notificationService.openErrorStrip).toHaveBeenCalledWith(
        ERROR_MUST_HAVE_AT_LEAST_ONE_OWNER,
      );
      expect(setMembers).toHaveBeenCalled();
      expect(ownerOnlyMember.roles).toEqual([mockRoles[0]]);
    });

    it('calls removeRole when a role is removed', () => {
      const otherMember: Member = {
        user: { userId: 'other-user' } as User,
        roles: [mockRoles[0], mockRoles[1]],
      } as Member;
      const roles: Role[] = [mockRoles[1]];
      component.saveMember(roles, otherMember);
      expect(memberService.removeRole).toHaveBeenCalledWith(
        'other-user',
        'owner',
      );
    });

    it('calls assignRolesToUser when a role is added', () => {
      const singleRoleMember: Member = {
        user: mockUser,
        roles: [mockRoles[1]],
      } as Member;
      const roles: Role[] = [mockRoles[0], mockRoles[1]];
      component.saveMember(roles, singleRoleMember);
      expect(memberService.assignRolesToUser).toHaveBeenCalledWith({
        changes: [{ userId: 'user-123', roles: ['owner', 'member'] }],
      });
    });

    it('shows success toast after assigning roles', () => {
      const singleRoleMember: Member = {
        user: mockUser,
        roles: [mockRoles[1]],
      } as Member;
      const roles: Role[] = [mockRoles[0], mockRoles[1]];
      component.saveMember(roles, singleRoleMember);
      expect(notificationService.openSuccessToast).toHaveBeenCalledWith(
        SUCCESS_CHANGING_MEMBERS_ROLE,
      );
    });

    it('shows error toast when assignRolesToUser fails', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      memberService.assignRolesToUser.mockReturnValue(errorObservable());
      const singleRoleMember: Member = {
        user: mockUser,
        roles: [mockRoles[1]],
      } as Member;
      const roles: Role[] = [mockRoles[0], mockRoles[1]];
      component.saveMember(roles, singleRoleMember);
      expect(notificationService.openErrorStrip).toHaveBeenCalledWith(
        ERROR_CHANGING_MEMBERS_ROLE,
      );
    });

    it('re-reads owner status after changing the current user roles', () => {
      const singleRoleMember: Member = {
        user: mockUser,
        roles: [mockRoles[1]],
      } as Member;
      memberService.myRoles.mockClear();
      component.saveMember([mockRoles[0], mockRoles[1]], singleRoleMember);
      expect(memberService.myRoles).toHaveBeenCalledTimes(1);
    });

    it('does not re-read owner status after changing another user roles', () => {
      const otherMember: Member = {
        user: { userId: 'other-user' } as User,
        roles: [mockRoles[1]],
      } as Member;
      memberService.myRoles.mockClear();
      component.saveMember([mockRoles[0], mockRoles[1]], otherMember);
      expect(memberService.myRoles).not.toHaveBeenCalled();
    });
  });
  describe('getSelectedRoleValues', () => {
    it('keeps the same role ids until the members change', () => {
      component.members.set([mockMember]);
      const roleIds = component.getSelectedRoleValues(mockMember);

      expect(roleIds).toEqual(mockMember.roles.map((r) => r.id));
      expect(component.getSelectedRoleValues(mockMember)).toBe(roleIds);

      component.members.set([...component.members()]);

      expect(component.getSelectedRoleValues(mockMember)).not.toBe(roleIds);
    });
  });

  describe('readMembers', () => {
    it('sets isLoading to false after load', () => {
      component.readMembers();
      expect(component.isLoading()).toBe(false);
    });

    it('does not throw when members is undefined', () => {
      memberService.users.mockReturnValue(of(undefined));
      expect(() => {
        component.readMembers();
      }).not.toThrow();
    });

    it('sets isUnauthorized to true and isLoading to false when users() errors with an unauthorized CombinedGraphQLErrors', () => {
      const unauthorizedError = new CombinedGraphQLErrors({
        errors: [{ message: 'Unauthorized' }],
      });
      memberService.users.mockReturnValue(throwError(() => unauthorizedError));

      component.readMembers();

      expect(CombinedGraphQLErrors.is(unauthorizedError)).toBe(true);
      expect(component.isUnauthorized()).toBe(true);
      expect(component.isLoading()).toBe(false);
    });

    it('keeps isUnauthorized false when users() errors with a non-unauthorized CombinedGraphQLErrors', () => {
      const otherGraphQLError = new CombinedGraphQLErrors({
        errors: [{ message: 'Some other error' }],
      });
      memberService.users.mockReturnValue(throwError(() => otherGraphQLError));

      component.readMembers();

      expect(component.isUnauthorized()).toBe(false);
      expect(component.isLoading()).toBe(false);
    });

    it('keeps isUnauthorized false when users() errors with a generic Error', () => {
      memberService.users.mockReturnValue(
        throwError(() => new Error('network error')),
      );

      component.readMembers();

      expect(component.isUnauthorized()).toBe(false);
      expect(component.isLoading()).toBe(false);
    });

    it('resets isUnauthorized to false at the start of a new readMembers call', () => {
      // Simulate a previous unauthorized state
      const unauthorizedError = new CombinedGraphQLErrors({
        errors: [{ message: 'unauthorized' }],
      });
      memberService.users.mockReturnValueOnce(
        throwError(() => unauthorizedError),
      );
      component.readMembers();
      expect(component.isUnauthorized()).toBe(true);

      // Next call succeeds — isUnauthorized must be reset
      memberService.users.mockReturnValue(of(mockUserConnection));
      component.readMembers();

      expect(component.isUnauthorized()).toBe(false);
    });

    it('matches "unauthorized" case-insensitively', () => {
      const uppercaseError = new CombinedGraphQLErrors({
        errors: [{ message: 'UNAUTHORIZED' }],
      });
      memberService.users.mockReturnValue(throwError(() => uppercaseError));

      component.readMembers();

      expect(component.isUnauthorized()).toBe(true);
    });
  });

  describe('newPageClicked', () => {
    it('updates currentPage and calls readMembers', () => {
      const spy = vi.spyOn(component, 'readMembers');
      component.newPageClicked(3);
      expect(component.currentPage).toBe(3);
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('pageButtons', () => {
    const buttonsFor = (totalItems: number, currentPage: number) => {
      component.totalItems.set(totalItems);
      component.itemsPerPage = 10;
      component.currentPage = currentPage;
      return component.pageButtons;
    };

    it('lists every page when there are at most 9', () => {
      expect(buttonsFor(50, 1)).toEqual([1, 2, 3, 4, 5]);
    });

    it('collapses the end near the first page', () => {
      expect(buttonsFor(200, 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 'ellipsis', 20]);
    });

    it('collapses the start near the last page', () => {
      expect(buttonsFor(200, 20)).toEqual([
        1,
        'ellipsis',
        14,
        15,
        16,
        17,
        18,
        19,
        20,
      ]);
    });

    it('collapses both sides in the middle', () => {
      expect(buttonsFor(200, 10)).toEqual([
        1,
        'ellipsis',
        8,
        9,
        10,
        11,
        12,
        'ellipsis',
        20,
      ]);
    });
  });

  describe('sortChange', () => {
    it('sorts by userId descending and reloads members', () => {
      const spy = vi.spyOn(component, 'readMembers');
      component.sortChange();
      expect(component.sortBy).toEqual({
        field: UserSortField.userId,
        direction: SortDirection.desc,
      });
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('onSearchSubmit', () => {
    it('resets to page 1 and sets searchTerm', () => {
      const spy = vi.spyOn(component, 'readMembers');
      component.onSearchSubmit('  hello  ');
      expect(component.currentPage).toBe(1);
      expect(component.searchTerm).toBe('hello');
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('noFiltersApplied', () => {
    it('returns true when no filters are set', () => {
      component.selectedFilterRoleIds = [];
      component.searchTerm = '';
      expect(component.noFiltersApplied()).toBe(true);
    });

    it('returns false when search term is set', () => {
      component.searchTerm = 'foo';
      expect(component.noFiltersApplied()).toBe(false);
    });

    it('returns false when role filters are set', () => {
      component.selectedFilterRoleIds = ['owner'];
      expect(component.noFiltersApplied()).toBe(false);
    });
  });

  describe('navigateToUserProfile', () => {
    it('calls routingService.openLink with correct url', () => {
      component.navigateToUserProfile('user-123');
      expect(routingService.openLink).toHaveBeenCalledWith({
        displayName: 'user-123',
        link: { url: '/users/user-123/overview', external: false },
      });
    });
  });

  describe('claim', () => {
    it('delegates to claimEntityService', () => {
      component.claim();
      expect(claimEntityService.claim).toHaveBeenCalled();
    });
  });
});
