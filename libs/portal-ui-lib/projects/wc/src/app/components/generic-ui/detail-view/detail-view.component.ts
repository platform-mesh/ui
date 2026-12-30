import {
  DashboardConfigKeyParams,
  calculateDashboardConfigKey,
  downloadFile,
  executeButtonAction,
  getFieldValue,
  hasUnresolvedPlaceholders,
  processGroupFields,
  resolveActionPathPlaceholders,
  resourcePlaceholderPaths,
  withRouteNamespace,
} from '../../../utils';
import { ErrorState } from '../../error/error-state.component';
import { ResourceFormModal } from '../resource-form-modal/resource-form-modal.component';
import { ResourceLogo } from '../resource-logo/resource-logo.component';
import { CARD_CATALOG, SECTIONS } from './cards';
import { DashboardConfigService } from './dashboard-config.service';
import {
  KubeConfigTemplateProps,
  kubeConfigTemplate,
} from './kubeconfig-template';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Button } from '@fundamental-ngx/ui5-webcomponents/button';
import { Label } from '@fundamental-ngx/ui5-webcomponents/label';
import { Option } from '@fundamental-ngx/ui5-webcomponents/option';
import { Select } from '@fundamental-ngx/ui5-webcomponents/select';
import { LuigiClient } from '@luigi-project/client/luigi-element';
import {
  ButtonSettings,
  CardConfig,
  Dashboard,
  DashboardConfig,
  DashboardLayout,
  DataFetchList,
  DataFetchTable,
  DeleteConfirmationDialog,
  DeleteResourceConfirmationConfig,
  EN_DEFAULTS,
  ResourceField,
  SectionConfig,
} from '@openmfp/ngx';
import { LuigiCoreService } from '@openmfp/portal-ui-lib';
import {
  DOWNLOAD_KUBECONFIG_FROM_SECRET_REF_ACTION,
  DashboardAction,
  DashboardDefinition,
  ModalResult,
  PlatformMeshFieldDefinition,
  Resource,
} from '@platform-mesh/portal-ui-lib/models';
import {
  AccountInfoService,
  ErrorHandlerService,
  GatewayService,
  KubeconfigSecretService,
  NamespaceService,
  ResourceNodeContext,
  ResourceRequestParams,
  ResourceService,
  isDownloadKubeconfigButtonSettings,
} from '@platform-mesh/portal-ui-lib/services';
import {
  generateGraphQLReadFields,
  getResourceValueByJsonPath,
  isNamespacedResource,
  permissionKey,
} from '@platform-mesh/portal-ui-lib/utils';
import { UI5CustomEvent } from '@ui5/webcomponents-base';
import _Select from '@ui5/webcomponents/dist/Select.js';
import { Subject, Subscription, firstValueFrom } from 'rxjs';
import { take, takeUntil } from 'rxjs/operators';

Dashboard.registerAngularComponents([DataFetchList, DataFetchTable]);

type ResourceReadState = 'loading' | 'ready' | 'error';

const SESSION_EXPIRED_ERROR_CODE = 401;
const RESOURCE_NOT_FOUND_ERROR_CODE = 404;
const RESOURCE_PENDING_DELETION_ERROR_CODE = 422;

@Component({
  selector: 'pm-detail-view',
  imports: [
    NgTemplateOutlet,
    ErrorState,
    Button,
    Label,
    Option,
    Select,
    ResourceField,
    ResourceFormModal,
    DeleteConfirmationDialog,
    ResourceLogo,
    Dashboard,
  ],
  standalone: true,
  templateUrl: './detail-view.component.html',
  styleUrl: './detail-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.Emulated,
})
export class DetailView {
  private resourceService = inject(ResourceService);
  private accountInfoService = inject(AccountInfoService);
  private gatewayService = inject(GatewayService);
  private kubeconfigSecretService = inject(KubeconfigSecretService);
  private errorHandlerService = inject(ErrorHandlerService);
  private dashboardConfigService = inject(DashboardConfigService);
  private luigiCoreService = inject(LuigiCoreService);
  private namespaceService = inject(NamespaceService);
  private destroyRef = inject(DestroyRef);
  private resourceReadGeneration = 0;
  private resourceReadSubscription?: Subscription;
  private readonly readContext = signal<ResourceNodeContext | undefined>(
    undefined,
  );
  private readonly readState = signal<ResourceReadState>('loading');
  protected readonly readErrorCode = signal(0);
  protected readonly canRetryRead = computed(
    () => this.readErrorCode() !== RESOURCE_PENDING_DELETION_ERROR_CODE,
  );
  protected readonly namespaceRequired = signal(false);
  protected readonly showNamespaceSelection = computed(
    () =>
      this.namespaceRequired() &&
      this.readErrorCode() !== SESSION_EXPIRED_ERROR_CODE,
  );
  protected readonly selectedNamespace = signal<string | undefined>(undefined);
  protected readonly namespaces = linkedSignal(
    () => this.context().namespaces ?? [],
  );
  private readonly cancelKubeconfigRead = new Subject<void>();
  protected readonly getResourceValueByJsonPath = getResourceValueByJsonPath;
  private createModal = viewChild<ResourceFormModal>('createModal');
  protected deleteDialogOpen = signal(false);
  protected deleteConfig = computed<DeleteResourceConfirmationConfig>(() => {
    const name = this.resourceId()?.toLowerCase() ?? '';
    return {
      title: `Delete ${name}`,
      message: `<p>Are you sure you want to delete ${this.resourceDefinition()?.entity} <b>${name}</b>?</p>
        <p class="dialog__message--critical">This action <b>cannot</b> be undone.</p>
        <p>Please type <b>${name}</b> to confirm:</p>`,
      confirmationText: name,
      confirmationPlaceholder: 'Type name',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
    };
  });

  LuigiClient = input.required<LuigiClient>();
  context = input.required<ResourceNodeContext>();
  resource = signal<Resource | undefined>(undefined);
  protected readonly viewState = computed(() =>
    this.effectiveContext() === this.readContext()
      ? this.readState()
      : 'loading',
  );

  // A detail view addresses exactly one resource, so the '-all-' namespace
  // selection can never satisfy its reads or mutations. When no real
  // namespace resolves from the context or the ?namespace param, recover it
  // from the route's namespaceId path param.
  protected effectiveContext = computed<ResourceNodeContext>(() => {
    const context = this.context();
    return withRouteNamespace(
      context,
      this.resourceService.getNamespace(context),
      this.LuigiClient().getPathParams?.(),
    );
  });

  resourceDefinition = computed(() => this.context().resourceDefinition);
  private dashboardDefinition = computed<DashboardDefinition>(() => {
    const dashboard = this.resourceDefinition()?.ui?.detailView?.dashboard;
    return this.isRecord(dashboard) ? dashboard : {};
  });
  private configuredDashboardConfig = computed<DashboardConfig>(() => {
    const config = this.dashboardDefinition().config;
    return this.isRecord(config) ? config : {};
  });
  private usesDashboardActions = computed(() =>
    Array.isArray(this.dashboardDefinition().customActions),
  );
  defaultTitle = computed(
    () => this.resource()?.spec?.displayName || this.resourceId() || '',
  );
  defaultDescription = computed(
    () =>
      `The ${this.resourceDefinition()?.entity} for ${this.resource()?.spec?.displayName || this.resourceId()}`,
  );

  resourceTitleDefinition = computed(
    () =>
      this.fieldText(
        this.resourceDefinition()?.ui?.detailView?.resourceTitle,
      ) ??
      this.configuredDashboardConfig().title ??
      this.defaultTitle(),
  );
  resourceDescriptionDefinition = computed(
    () =>
      this.fieldText(
        this.resourceDefinition()?.ui?.detailView?.resourceDescription,
      ) ??
      this.configuredDashboardConfig().description ??
      this.defaultDescription(),
  );

  resourceDetailFields = computed(
    () => this.resourceDefinition()?.ui?.detailView?.fields ?? [],
  );
  resourceCreateEditFields = computed(
    () => this.resourceDefinition()?.ui?.createView?.fields ?? [],
  );
  resourceId = computed(() => this.context().resourceId);
  workspacePath = computed(() =>
    this.gatewayService.resolveKcpPath(this.context()),
  );
  viewFields = computed(() => processGroupFields(this.resourceDetailFields()));
  showDownloadKubeconfig = computed(
    () =>
      this.resourceDefinition()?.ui?.detailView?.showDownloadKubeconfig ??
      false,
  );
  configuredActions = computed<PlatformMeshFieldDefinition[]>(() => {
    // Content configuration is runtime JSON, so guard the shape.
    const actions = this.usesDashboardActions()
      ? this.dashboardDefinition()
          .customActions?.filter((action) => this.isRecord(action))
          .map((action) => this.dashboardActionField(action))
      : this.resourceDefinition()?.ui?.detailView?.actions;
    return Array.isArray(actions)
      ? actions.filter(
          (action) =>
            !!action?.uiSettings?.buttonSettings &&
            (!action.requirePermission ||
              this.canDoAction(action.requirePermission)),
        )
      : [];
  });
  isDownloadingKubeConfig = signal(false);
  isDemoEnabled = computed(() =>
    this.LuigiClient().getActiveFeatureToggles().includes('neoNephosDemo'),
  );

  private isNamespaced = computed(() => isNamespacedResource(this.context()));
  private instancePermissions = computed(() => {
    // The permission key must mirror how the host seeded portalPermissions
    // (namespace from the raw context, not the route-repaired one), or the
    // lookup misses and action gating silently falls open.
    return this.permissionsFor(
      this.resourceId(),
      this.resourceService.getNamespace(this.context()),
    );
  });

  customActions = computed(() => {
    if (this.viewState() !== 'ready' || !this.resource()) return [];
    const customActions: ButtonSettings[] = [];

    if (this.showDownloadKubeconfig()) {
      customActions.push({
        action: 'download-kubeconfig',
        text: 'Download kubeconfig',
        icon: 'download-from-cloud',
        design: 'Default',
        tooltip: 'Download kubeconfig',
      });
    }

    if (this.resource()) {
      if (this.canDoAction('update')) {
        customActions.push({
          action: 'edit',
          text: 'Edit',
          icon: 'edit',
          design: 'Default',
        });
      }

      if (this.canDoAction('delete')) {
        customActions.push({
          action: 'delete',
          text: 'Delete',
          icon: 'delete',
          design: 'Negative',
        });
      }
    }

    customActions.push(
      ...this.configuredActions()
        .filter((action) => {
          const buttonSettings = action.uiSettings?.buttonSettings;
          return (
            !isDownloadKubeconfigButtonSettings(buttonSettings) ||
            this.kubeconfigSecretService.isSecretReferenceAvailable(
              buttonSettings,
              this.resource(),
              this.effectiveContext(),
            )
          );
        })
        .flatMap((action) => action.uiSettings?.buttonSettings ?? []),
    );

    return customActions;
  });

  i18n = computed(() => {
    return {
      ...EN_DEFAULTS,
      title: this.resourceTitleDefinition(),
      description: this.resourceDescriptionDefinition(),
    };
  });

  dashboardConfig = computed<DashboardConfig>(() => {
    const config = this.configuredDashboardConfig();
    const backgroundImageUrl = this.isDemoEnabled()
      ? ''
      : (this.resourceDefinition()?.ui?.detailView?.backgroundImageUrl ??
        config.backgroundImageUrl);

    return {
      ...config,
      title: this.resourceTitleDefinition(),
      description: this.resourceDescriptionDefinition(),
      editable: config.editable ?? this.isDemoEnabled(),
      backgroundImageUrl,
    };
  });

  cardCatalog = computed<CardConfig[]>(
    () =>
      this.configuredList(this.dashboardDefinition().cardCatalog) ??
      (this.isDemoEnabled() ? CARD_CATALOG : []),
  );
  sections = computed<SectionConfig[]>(
    () =>
      this.configuredList(this.dashboardDefinition().sections) ??
      (this.isDemoEnabled() ? SECTIONS : []),
  );
  private savedLayoutKeyParams = computed<DashboardConfigKeyParams>(
    () => ({
      workspacePath: this.workspacePath(),
      entity: this.resourceDefinition()?.entity,
      resourceId: this.resourceId(),
      userId: this.context().userId,
      seed: this.isDemoEnabled() ? 'demo' : '',
    }),
    {
      equal: (a, b) =>
        calculateDashboardConfigKey(a) === calculateDashboardConfigKey(b),
    },
  );
  savedLayout = computed<DashboardLayout | null>(() => {
    const params = this.savedLayoutKeyParams();
    return untracked(() =>
      this.dashboardConfigService.read(params, {
        cardCatalog: this.cardCatalog(),
        sections: this.sections(),
      }),
    );
  });

  onActionButtonClick({
    event,
    action,
  }: {
    event: MouseEvent;
    action: ButtonSettings;
  }): void {
    if (this.viewState() !== 'ready' || !this.resource()) return;
    const resource = this.resource();
    switch (action.action) {
      case DOWNLOAD_KUBECONFIG_FROM_SECRET_REF_ACTION:
        void this.downloadKubeconfigFromSecretRef(action);
        break;
      case 'download-kubeconfig':
        this.downloadKubeConfig();
        break;
      case 'edit':
        if (resource) this.openEditResourceModal(event);
        break;
      case 'delete':
        if (resource) this.openDeleteResourceModal(event);
        break;
      default:
        this.executeConfiguredAction(action, resource);
        break;
    }
  }

  constructor() {
    effect((onCleanup) => {
      this.readResource();
      onCleanup(() => this.resourceReadSubscription?.unsubscribe());
    });

    this.destroyRef.onDestroy(() => {
      this.resourceReadGeneration += 1;
      this.cancelKubeconfigRead.next();
      this.cancelKubeconfigRead.complete();

      // Safety net — the dashboard's `unsavedChangesChange` does not fire on
      // teardown, so explicitly clear Luigi's dirty flag to avoid leaving the
      // shell locked on stale state if this view is destroyed mid-edit.
      this.setLuigiPageDirty(false);
    });
  }

  /**
   * Forwards the dashboard's `hasUnsavedChanges` state to Luigi so node
   * changes (sidebar/breadcrumb navigation, top nav, etc.) trigger Luigi's
   * own "unsaved changes" prompt. Bound from the template via
   * `(unsavedChangesChange)`.
   */
  protected setLuigiPageDirty(dirty: boolean): void {
    this.LuigiClient().uxManager().setDirtyStatus(dirty);
  }

  private readResource() {
    this.resourceReadSubscription?.unsubscribe();
    this.resourceReadGeneration += 1;
    const generation = this.resourceReadGeneration;
    const context = this.effectiveContext();
    const isCurrentRead = () =>
      generation === this.resourceReadGeneration &&
      context === this.effectiveContext();
    this.cancelKubeconfigRead.next();

    // A custom element can be reused with a different workspace or resource.
    // Drop the previous payload before resolving the new context so actions
    // can never combine an old Secret reference with a new workspace path.
    this.resource.set(undefined);
    this.readContext.set(context);
    this.readState.set('loading');
    this.namespaceRequired.set(
      this.isNamespaced() && !this.resourceService.getNamespace(context),
    );
    this.selectedNamespace.set(undefined);
    const resourceDefinition = this.getResourceDefinition();
    const fields = this.getDetailViewQueryFields();

    const params: ResourceRequestParams = resourceDefinition;

    const resourceId = this.resourceId();
    if (!resourceId) {
      this.LuigiClient().uxManager().showAlert({
        text: 'Resource ID is not defined',
        type: 'error',
      });

      throw new Error('Resource ID is not defined');
    }

    this.resourceReadSubscription = this.resourceService
      .read(
        resourceId,
        params,
        fields,
        context,
        params.entity.toLowerCase() === 'account',
      )
      .subscribe({
        next: (result) => {
          if (!isCurrentRead()) return;
          if (result?.metadata?.deletionTimestamp) {
            this.showReadError(RESOURCE_PENDING_DELETION_ERROR_CODE);
            return;
          }
          this.resource.set(result ?? undefined);
          if (result) {
            this.readState.set('ready');
          } else {
            this.showReadError(RESOURCE_NOT_FOUND_ERROR_CODE);
          }
        },
        error: (error) => {
          if (!isCurrentRead()) return;
          const code = this.errorHandlerService.errorCode(error);
          if (!this.errorHandlerService.navigateToErrorPageIfForbidden(code)) {
            this.showReadError(code);
          }
        },
        complete: () => {
          if (isCurrentRead() && untracked(this.readState) === 'loading') {
            this.showReadError(RESOURCE_NOT_FOUND_ERROR_CODE);
          }
        },
      });
    return this.resourceReadSubscription;
  }

  private showReadError(code: number) {
    this.readErrorCode.set(code);
    this.readState.set('error');
  }

  retryRead() {
    if (untracked(this.viewState) !== 'error') {
      return;
    }

    if (!untracked(this.namespaceRequired)) {
      this.readResource();
      return;
    }

    if (untracked(this.selectedNamespace)) {
      this.luigiCoreService.configChanged();
    }
  }

  protected refreshNamespaces() {
    this.namespaceService.list(this.effectiveContext()).subscribe({
      next: (namespaces) => {
        this.namespaces.set(namespaces);
      },
      error: (error) => {
        this.errorHandlerService.handleError(
          error,
          'Failed to read namespaces.',
        );
      },
    });
  }

  protected selectNamespace(event: UI5CustomEvent<_Select, 'change'>) {
    const namespace = event.detail.selectedOption.value || undefined;
    this.selectedNamespace.set(namespace);
    this.LuigiClient().addCoreSearchParams({ namespace }, false, true);
  }

  navigateToParent() {
    const parentNavigationContext =
      this.context().parentNavigationContexts?.at(0);

    if (!parentNavigationContext) {
      this.LuigiClient().uxManager().showAlert({
        text: 'Parent navigation context is not defined',
        type: 'error',
      });

      throw new Error('Parent navigation context is not defined');
    }

    this.LuigiClient()
      .linkManager()
      .fromContext(parentNavigationContext)
      .navigate('/');
  }

  openDeleteResourceModal(event: MouseEvent) {
    event.stopPropagation?.();
    this.deleteDialogOpen.set(true);
  }

  openEditResourceModal(event: MouseEvent) {
    event.stopPropagation?.();
    const resourceDefinition = this.getResourceDefinition();
    // The edit form works on createView.fields, which the detail read does
    // not fetch - refetch the resource with exactly that selection so the
    // form is prefilled with current values.
    const fields = generateGraphQLReadFields(this.resourceCreateEditFields());

    this.resourceService
      .read(
        this.getResourceId(),
        resourceDefinition,
        fields,
        this.effectiveContext(),
        resourceDefinition.entity.toLowerCase() === 'account',
      )
      .pipe(take(1))
      .subscribe({
        next: (resource) => void this.createModal()?.open(resource),
        error: (error) => {
          this.errorHandlerService.handleError(error);
        },
      });
  }

  delete(resource: Resource) {
    const resourceDefinition = this.getResourceDefinition();
    const resourceId = this.getResourceId();

    const resourceToDelete: Resource = {
      ...resource,
      metadata: { name: resourceId },
    };

    this.resourceService
      .delete(
        resourceToDelete,
        resourceDefinition,
        this.effectiveContext(),
        resourceDefinition.entity.toLowerCase() === 'account',
      )
      .subscribe({
        next: async (_result) => {
          this.deleteDialogOpen.set(false);
          console.debug('Resource deleted.');
          this.navigateToParent();
        },
        error: (error) => {
          this.errorHandlerService.handleError(
            error,
            `Failure! Could not delete resource: ${resource.metadata.name}.`,
          );
        },
      });
  }

  update(resource: Resource) {
    const resourceDefinition = this.getResourceDefinition();
    const resourceId = this.getResourceId();
    const fields = this.getDetailViewQueryFields();
    const context = this.effectiveContext();
    const resourceToUpdate: Resource = {
      ...resource,
      metadata: { name: resourceId },
    };

    this.resourceService
      .update(
        resourceToUpdate,
        resourceDefinition,
        context,
        resourceDefinition.entity.toLowerCase() === 'account',
        fields,
      )
      .subscribe({
        next: (result) => {
          if (context !== this.effectiveContext()) {
            return;
          }

          this.resource.set(result);
          this.createModal()?.close();
          console.debug('Resource updated', result);
        },
        error: (error) => {
          this.errorHandlerService.handleError(
            error,
            `Failure! Could not update resource: ${resource.metadata.name}.`,
          );
        },
      });
  }

  async downloadKubeConfig() {
    if (this.isDownloadingKubeConfig()) {
      return;
    }

    try {
      this.isDownloadingKubeConfig.set(true);
      const { accountId, portalContext, accountPath, kcpCA } = this.context();
      const accountInfo = await firstValueFrom(
        this.accountInfoService.read(this.context()),
      );
      const oidc = accountInfo?.spec.oidc;
      const kubeconfigProps: KubeConfigTemplateProps = {
        clusterName: accountId ?? '',
        serverUrl: `${portalContext.kcpWorkspaceUrl}:${accountPath}`,
        kcpCA: kcpCA ?? '',
        oidcIssuerUrl: oidc?.issuerUrl ?? '',
        oidcKubectlClientId: oidc?.clients.kubectl?.clientId ?? '',
        oidcKubectlClientSecret: oidc?.clients.kubectl?.clientSecret ?? '',
        oidcScopes: oidc?.scopes ?? [],
        oidcCA: oidc?.ca ?? '',
      };

      const kubeConfig = kubeConfigTemplate(kubeconfigProps);
      downloadFile(kubeConfig, 'kubeconfig.yaml', 'application/yaml');
    } catch (error: unknown) {
      void this.LuigiClient()
        .uxManager()
        .showAlert({
          text: `Failed to download kubeconfig: ${this.getErrorMessage(error)}`,
          type: 'error',
        });
    } finally {
      this.isDownloadingKubeConfig.set(false);
    }
  }

  async downloadKubeconfigFromSecretRef(buttonSettings: ButtonSettings) {
    if (this.isDownloadingKubeConfig() || this.viewState() !== 'ready') {
      return;
    }

    const resource = this.resource();
    const context = this.effectiveContext();
    const resourceReadGeneration = this.resourceReadGeneration;

    try {
      this.isDownloadingKubeConfig.set(true);
      const kubeconfig = await firstValueFrom(
        this.kubeconfigSecretService
          .readKubeconfig(buttonSettings, resource, context)
          .pipe(takeUntil(this.cancelKubeconfigRead)),
      );

      if (
        resourceReadGeneration !== this.resourceReadGeneration ||
        context !== this.effectiveContext() ||
        resource !== this.resource()
      ) {
        return;
      }

      downloadFile(
        kubeconfig.contents,
        kubeconfig.filename,
        'application/yaml',
      );
    } catch (error: unknown) {
      if (
        resourceReadGeneration !== this.resourceReadGeneration ||
        context !== this.effectiveContext() ||
        resource !== this.resource()
      ) {
        return;
      }

      void this.LuigiClient()
        .uxManager()
        .showAlert({
          text: `Failed to download kubeconfig: ${this.getErrorMessage(error)}`,
          type: 'error',
        });
    } finally {
      this.isDownloadingKubeConfig.set(false);
    }
  }

  private getResourceDefinition() {
    const resourceDefinition = this.resourceDefinition();
    if (!resourceDefinition) {
      this.LuigiClient().uxManager().showAlert({
        text: 'Resource definition is not defined',
        type: 'error',
      });

      throw new Error('Resource definition is not defined');
    }

    return resourceDefinition;
  }

  private getDetailViewQueryFields() {
    const resourceDefinition = this.getResourceDefinition();
    const additionalFields: PlatformMeshFieldDefinition[] = [
      { property: 'metadata.deletionTimestamp' },
    ];

    if (resourceDefinition.ui?.detailView?.resourceDescription) {
      additionalFields.push(
        resourceDefinition.ui.detailView.resourceDescription,
      );
    }

    if (this.isNamespaced()) {
      additionalFields.push({ property: 'metadata.namespace' });
    }

    if (resourceDefinition.ui?.detailView?.resourceTitle) {
      additionalFields.push(resourceDefinition.ui.detailView.resourceTitle);
    }

    this.configuredActions().forEach((action) => {
      if (this.usesDashboardActions()) {
        additionalFields.push(
          ...resourcePlaceholderPaths(action.value).map((property) => ({
            property,
          })),
        );
      }

      if (
        isDownloadKubeconfigButtonSettings(action.uiSettings?.buttonSettings)
      ) {
        additionalFields.push(
          ...this.kubeconfigSecretService.secretReferenceQueryFields(
            action.uiSettings?.buttonSettings,
          ),
        );
      }
    });

    // The query covers exactly what the detail view renders
    // (ui.detailView.fields); createView is a separate field set and is not
    // part of the detail read.
    return generateGraphQLReadFields(
      this.resourceDetailFields().concat(additionalFields),
    );
  }

  private getResourceId() {
    const resourceId = this.resourceId();
    if (!resourceId) {
      this.LuigiClient().uxManager().showAlert({
        text: 'Resource ID is not defined',
        type: 'error',
      });

      throw new Error('Resource ID is not defined');
    }

    return resourceId;
  }

  private canDoAction(action: string): boolean {
    return this.instancePermissions()?.includes(action) ?? true;
  }

  private permissionsFor(
    name: string | undefined,
    namespace: string | undefined,
  ): string[] | undefined {
    return this.context().portalPermissions?.[
      permissionKey({
        resource: this.getResourceDefinition()?.permissionsDefinition?.resource,
        name,
        namespace,
      })
    ];
  }

  private configuredActionFor(
    buttonSettings: ButtonSettings,
  ): PlatformMeshFieldDefinition | undefined {
    // The dashboard returns the exact ButtonSettings object it received. The
    // enclosing field is still needed to resolve a dynamic path/reference.
    return this.configuredActions().find(
      (action) => action.uiSettings?.buttonSettings === buttonSettings,
    );
  }

  private executeConfiguredAction(
    buttonSettings: ButtonSettings,
    resource: Resource | undefined,
  ): void {
    const action = this.configuredActionFor(buttonSettings);
    if (!action) {
      this.showConfiguredActionError();
      return;
    }

    const resolvedAction = this.withResourcePlaceholders(action, resource);
    if (
      typeof resolvedAction.value === 'string' &&
      this.usesDashboardActions() &&
      hasUnresolvedPlaceholders(resolvedAction.value)
    ) {
      this.showConfiguredActionError();
      return;
    }

    const resourceReadGeneration = this.resourceReadGeneration;
    try {
      executeButtonAction<Resource | undefined>(
        this.LuigiClient(),
        resolvedAction,
        resource,
        this.context(),
        (result) => {
          this.reloadAfterSubmit(
            buttonSettings,
            result,
            resourceReadGeneration,
          );
        },
      );
    } catch {
      this.showConfiguredActionError();
    }
  }

  private dashboardActionField(
    action: DashboardAction,
  ): PlatformMeshFieldDefinition {
    return {
      value: action?.path,
      requirePermission: action?.requirePermission,
      uiSettings: { buttonSettings: action },
    };
  }

  private withResourcePlaceholders(
    action: PlatformMeshFieldDefinition,
    resource: Resource | undefined,
  ): PlatformMeshFieldDefinition {
    if (
      !this.usesDashboardActions() ||
      !resource ||
      typeof action.value !== 'string'
    ) {
      return action;
    }

    return {
      ...action,
      value: resolveActionPathPlaceholders(
        action.value,
        resource,
        this.context(),
      ),
    };
  }

  private reloadAfterSubmit(
    buttonSettings: DashboardAction,
    result: ModalResult | undefined,
    resourceReadGeneration: number,
  ): void {
    if (
      resourceReadGeneration === this.resourceReadGeneration &&
      this.usesDashboardActions() &&
      buttonSettings.reloadOnSubmit &&
      result?.data?.status === 'submit'
    ) {
      this.readResource();
    }
  }

  private fieldText(
    field: PlatformMeshFieldDefinition | undefined,
  ): string | undefined {
    if (!this.isRecord(field)) return undefined;
    const value: unknown = getFieldValue(field, this.resource()) ?? field.label;
    if (typeof value === 'number') return String(value);
    return typeof value === 'string' && value !== '' ? value : undefined;
  }

  private configuredList<T>(list: T[] | undefined): T[] | undefined {
    return Array.isArray(list) ? list : undefined;
  }

  private isRecord<T extends object>(value: T | undefined): value is T {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private showConfiguredActionError(): void {
    void this.LuigiClient().uxManager().showAlert({
      text: 'Configured action could not be executed',
      type: 'error',
    });
  }

  private getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  protected dashboardConfigurationChanged(layout: DashboardLayout) {
    this.dashboardConfigService.write(this.savedLayoutKeyParams(), layout);
  }
}
