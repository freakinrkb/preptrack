import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workspacePage,workspaceUrl} from '../src/navigation.js';

const origin='https://example.test:8443';
for(const [page,path] of Object.entries({
  'Overview':'/', 'DSA library':'/dsa', 'System design':'/system-design',
  'LLD case studies':'/lld', 'LLD video library':'/videos',
  'Review queue':'/review-queue', 'Bookmarks':'/bookmarks', 'Insights':'/insights',
})){
  test(page+' survives reload without retaining unrelated query parameters',()=>{
    const url=workspaceUrl(page,new URL(origin+'/?review=lectures&lecture=example&timing=1'));
    assert.equal(url.href,origin+path+'?timing=1');
    assert.equal(workspacePage(new URL(url.href),'USER'),page);
  });
}
test('owner links and access boundaries',()=>{
  const route=(path,role='USER')=>workspacePage(new URL(origin+path),role);
  assert.equal(route('/?review=lectures'),'LLD video library');
  assert.equal(route('/videos/?lecture=example'),'LLD video library');
  assert.equal(route('/catalog-corrections','ADMIN'),'Catalog corrections');
  assert.equal(route('/catalog-corrections'),'Overview');
  assert.equal(route('/unknown'),'Overview');
});
