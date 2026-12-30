import { gatewayMocks, restMocks, searchMocks } from '../mocks/mock-catalog.ts';
import {
  type MockVariables,
  loadMockResponse,
} from '../mocks/mock-response.ts';
import {
  type GatewayOperation,
  isGatewayPath,
  parseGatewayRequest,
} from './gateway-request.ts';
import type { Page, Route } from '@playwright/test';

export type BackendEndpoint =
  GatewayOperation | 'accountEntityConfig' | 'searchResources' | 'cardData';

export interface SearchRequest {
  q: string;
  resource: string | undefined;
  page: number;
  limit: number;
  filters: Record<string, string>;
  fields?: string;
  sort?: string;
  ascending?: string;
}

interface SearchResponse {
  results: {
    id: string;
    source: {
      default_fields: Record<string, string>;
      filterable_fields: Record<string, string>;
      semantic_fields: Record<string, string>;
      custom_fields?: Record<string, string>;
    };
  }[];
  source: string;
  totalCount: number;
  nextCursor: string;
}

export interface BackendRequest {
  endpoint: BackendEndpoint;
  accountName: string | undefined;
  namespace?: string;
  searchTerm?: string;
  search?: SearchRequest;
  cardDataName?: string;
}

const accountEntityConfigPath = '/rest/config/core_platform-mesh_io_account';
const accountEntityConfigAccountParam = 'core_platform-mesh_io_account';
const searchApiPath = '/api/search';
const cardDataPath = '/card-data/';

export class PortalBackendMock {
  readonly requests: BackendRequest[] = [];
  readonly unhandledRequests: string[] = [];

  private readonly gatewayDefaults: Record<GatewayOperation, string> = {
    accountsList: gatewayMocks.accountsListWithFourReadyAccounts,
    accountsWatch: gatewayMocks.accountsWatchClosingWithoutChanges,
    accountInfoRead: gatewayMocks.accountInfoReadSucceeds,
    accountRead: gatewayMocks.accountReadSucceeds,
    logicalClusterRead: gatewayMocks.logicalClusterReadReady,
    httpBinsList: gatewayMocks.httpBinsListWithTwoReadyHttpBins,
    httpBinsWatch: gatewayMocks.httpBinsWatchClosingWithoutChanges,
    httpBinRead: gatewayMocks.httpBinReadForHttpBinBetaInTeamB,
    namespacesList: gatewayMocks.namespacesListWithTeamAAndTeamB,
    namespacesWatch: gatewayMocks.namespacesWatchClosingWithoutChanges,
  };
  private readonly gatewayOverrides = new Map<string, string>();
  private readonly accountEntityConfigOverrides = new Map<string, string>();
  private readonly cardDataResponses = new Map<string, string>();
  private searchResponse: string = searchMocks.resultsWithTwoWidgets;
  private searchResourcesResponse: string = searchMocks.indexedResources;
  private readonly page: Page;
  private readonly portalOrigin: string;

  constructor(page: Page, portalOrigin: string) {
    this.page = page;
    this.portalOrigin = portalOrigin;
  }

  async install(): Promise<void> {
    await this.page.route('**/*', (route) => this.handle(route));
  }

  respondToAccountInfoRead(accountName: string, mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('accountInfoRead', accountName),
      mockFile,
    );
  }

  respondToAccountRead(accountName: string, mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('accountRead', accountName),
      mockFile,
    );
  }

  respondToHttpBinRead(accountName: string, mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('httpBinRead', accountName),
      mockFile,
    );
  }

  respondToNamespacesList(accountName: string, mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('namespacesList', accountName),
      mockFile,
    );
  }

  respondToAccountsList(mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('accountsList', undefined),
      mockFile,
    );
  }

  respondToHttpBinsList(accountName: string, mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('httpBinsList', accountName),
      mockFile,
    );
  }

  respondToLogicalClusterRead(accountName: string, mockFile: string): void {
    this.gatewayOverrides.set(
      this.overrideKey('logicalClusterRead', accountName),
      mockFile,
    );
  }

  respondToSearch(mockFile: string): void {
    this.searchResponse = mockFile;
  }

  respondToSearchResources(mockFile: string): void {
    this.searchResourcesResponse = mockFile;
  }

  respondToAccountEntityConfig(accountName: string, mockFile: string): void {
    this.accountEntityConfigOverrides.set(accountName, mockFile);
  }

  respondToCardData(name: string, mockFile: string): void {
    this.cardDataResponses.set(name, mockFile);
  }

  requestsTo(
    endpoint: BackendEndpoint,
    accountName?: string,
  ): BackendRequest[] {
    return this.requests.filter(
      (request) =>
        request.endpoint === endpoint &&
        (accountName === undefined || request.accountName === accountName),
    );
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const url = new URL(request.url());

    if (url.origin !== this.portalOrigin) {
      return route.abort('blockedbyclient');
    }

    if (request.method() === 'GET' && url.pathname === '/rest/envconfig') {
      return this.fulfill(route, restMocks.envConfigForTestOrgWithoutAuth);
    }

    if (request.method() === 'GET' && url.pathname === '/rest/config') {
      return this.fulfill(route, restMocks.portalConfigWithHomeAndAccounts, {
        portalOrigin: this.portalOrigin,
      });
    }

    if (
      request.method() === 'GET' &&
      url.pathname === accountEntityConfigPath
    ) {
      const accountName =
        url.searchParams.get(accountEntityConfigAccountParam) ?? '';
      this.requests.push({ endpoint: 'accountEntityConfig', accountName });
      return this.fulfill(
        route,
        this.accountEntityConfigOverrides.get(accountName) ??
          restMocks.accountEntityConfigWithDashboard,
        { accountName, portalOrigin: this.portalOrigin },
      );
    }

    if (
      request.method() === 'GET' &&
      url.pathname === searchApiPath + '/resources'
    ) {
      return this.fulfill(route, this.searchResourcesResponse);
    }

    if (request.method() === 'GET' && url.pathname === searchApiPath) {
      return this.handleResourceSearch(route, url);
    }

    if (request.method() === 'GET' && url.pathname.startsWith(cardDataPath)) {
      return this.handleCardDataRequest(route, url);
    }

    if (request.method() === 'POST' && isGatewayPath(url.pathname)) {
      return this.handleGatewayRequest(route);
    }

    if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/api/')) {
      return this.rejectUnhandled(route);
    }

    return route.fallback();
  }

  private async handleResourceSearch(route: Route, url: URL): Promise<void> {
    const search: SearchRequest = {
      q: url.searchParams.get('q') ?? '*',
      resource: url.searchParams.get('resource') ?? undefined,
      page: Number(url.searchParams.get('page')),
      limit: Number(url.searchParams.get('limit')),
      filters: Object.fromEntries(
        [...url.searchParams]
          .filter(([key]) => key.startsWith('filter.'))
          .map(([key, value]) => [key.slice('filter.'.length), value]),
      ),
      fields: url.searchParams.get('fields') ?? undefined,
      sort: url.searchParams.get('sort') ?? undefined,
      ascending: url.searchParams.get('ascending') ?? undefined,
    };
    this.requests.push({
      endpoint: 'searchResources',
      accountName: undefined,
      searchTerm: url.searchParams.get('q') ?? undefined,
      search,
    });

    if (this.searchResponse !== searchMocks.httpBinsWithTwelveSearchResults) {
      return this.fulfill(route, this.searchResponse);
    }

    const response = loadMockResponse(this.searchResponse);
    const body = response.body as SearchResponse;
    const matches = body.results.filter((resource) => {
      const fields = {
        ...resource.source.default_fields,
        ...resource.source.filterable_fields,
        ...resource.source.semantic_fields,
      };
      return (
        Object.entries(search.filters).every(
          ([key, value]) => fields[key] === value,
        ) &&
        (search.q === '*' ||
          Object.values(fields)
            .join(' ')
            .toLowerCase()
            .includes(search.q.toLowerCase()))
      );
    });

    const sorted = search.sort
      ? [...matches].sort((a, b) => {
          const sortKey = search.sort as string;
          const dir = search.ascending === 'false' ? -1 : 1;
          const allA = {
            ...a.source.default_fields,
            ...a.source.filterable_fields,
            ...a.source.semantic_fields,
            ...a.source.custom_fields,
          };
          const allB = {
            ...b.source.default_fields,
            ...b.source.filterable_fields,
            ...b.source.semantic_fields,
            ...b.source.custom_fields,
          };
          const va = String(allA[sortKey] ?? '');
          const vb = String(allB[sortKey] ?? '');
          return dir * va.localeCompare(vb);
        })
      : matches;
    const start = (search.page - 1) * search.limit;
    await route.fulfill({
      status: response.status,
      json: {
        ...body,
        results: sorted.slice(start, start + search.limit),
        totalCount: sorted.length,
        nextCursor:
          start + search.limit < sorted.length
            ? String(start + search.limit)
            : '',
      },
    });
  }

  private async handleCardDataRequest(route: Route, url: URL): Promise<void> {
    const cardDataName = url.pathname.slice(cardDataPath.length);
    const mockFile = this.cardDataResponses.get(cardDataName);
    if (!mockFile) {
      return this.rejectUnhandled(route);
    }

    this.requests.push({
      endpoint: 'cardData',
      accountName: undefined,
      cardDataName,
    });
    return this.fulfill(route, mockFile);
  }

  private async handleGatewayRequest(route: Route): Promise<void> {
    const { operation, accountName, namespace } = parseGatewayRequest(
      route.request(),
    );
    if (!operation) {
      return this.rejectUnhandled(route);
    }

    this.requests.push({ endpoint: operation, accountName, namespace });
    const mockFile =
      this.gatewayOverrides.get(this.overrideKey(operation, accountName)) ??
      this.gatewayDefaults[operation];

    return this.fulfill(route, mockFile, { accountName: accountName ?? '' });
  }

  private async fulfill(
    route: Route,
    mockFile: string,
    variables?: MockVariables,
  ): Promise<void> {
    const { status, contentType, body } = loadMockResponse(mockFile, variables);
    await route.fulfill({
      status,
      contentType: contentType ?? 'application/json',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  }

  private async rejectUnhandled(route: Route): Promise<void> {
    const request = route.request();
    this.unhandledRequests.push(`${request.method()} ${request.url()}`);
    await route.fulfill({ status: 501, body: 'No mock for this request' });
  }

  private overrideKey(
    operation: GatewayOperation,
    accountName: string | undefined,
  ): string {
    return `${operation}/${accountName}`;
  }
}
