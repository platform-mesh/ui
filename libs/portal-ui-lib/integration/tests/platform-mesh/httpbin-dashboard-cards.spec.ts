import { expect, test } from '../../fixtures/portal-test.ts';
import { cardDataMocks, restMocks } from '../../mocks/mock-catalog.ts';
import { HttpBinPage } from '../../pages/httpbin.page.ts';
import { PortalShell } from '../../pages/portal-shell.ts';

const selectedAccount = 'account-gamma';
const selectedHttpBin = 'httpbin-beta';
const selectedHttpBinNamespace = 'team-b';
const cardDataName = 'httpbin-endpoints';
const endpoints = [
  { path: '/get', method: 'GET' },
  { path: '/post', method: 'POST' },
];

test.describe('data-fetch cards configured on the httpbin dashboard', () => {
  test('shows the fetched rows in the list card and the table card and fetches the data once per card', async ({
    page,
    portalBackend,
  }) => {
    const httpBin = new HttpBinPage(page);
    const portalShell = new PortalShell(page);
    portalBackend.respondToAccountEntityConfig(
      selectedAccount,
      restMocks.accountEntityConfigWithHttpBinDataFetchCards,
    );
    portalBackend.respondToCardData(
      cardDataName,
      cardDataMocks.httpBinEndpoints,
    );

    await page.goto(
      `${HttpBinPage.path(selectedAccount, selectedHttpBin, HttpBinPage.dashboard)}?namespace=${selectedHttpBinNamespace}`,
    );

    await expect
      .poll(() => portalShell.renderedViews())
      .toEqual([HttpBinPage.viewName]);
    for (const { path, method } of endpoints) {
      await expect(httpBin.dataFetchListItem(path)).toBeVisible();
      await expect(
        httpBin.dataFetchTableRow(path).getByText(method, { exact: true }),
      ).toBeVisible();
    }
    expect(
      portalBackend
        .requestsTo('cardData')
        .map((request) => request.cardDataName),
    ).toEqual([cardDataName, cardDataName]);
  });
});
