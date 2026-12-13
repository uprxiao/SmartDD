// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {NativeProfileProbe} from './native-profile-probe';
const api=vi.hoisted(()=>({status:vi.fn(),start:vi.fn(),receipt:vi.fn(),authorStatus:vi.fn(),startAuthor:vi.fn(),authorReceipt:vi.fn()}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{botNativeProfile:api}}));
const target={kind:'profile' as const,profileId:'fixture-profile',model:'fixture-model',effort:'high'};
const clients:QueryClient[]=[];
beforeEach(()=>api.authorStatus.mockResolvedValue({state:'unavailable',detail:'',requestId:null,updatedAt:null,proofDigest:null}));
afterEach(()=>{cleanup();for(const c of clients.splice(0))c.clear();localStorage.clear();vi.resetAllMocks();});
function view(readOnly=false){const c=new QueryClient({defaultOptions:{queries:{retry:false}}});clients.push(c);return render(<QueryClientProvider client={c}><NativeProfileProbe target={target} readOnly={readOnly}/></QueryClientProvider>);}
it('checks qualification without a provider call, requires explicit real provider consent, and consumes original receipt',async()=>{
  api.status.mockResolvedValue({state:'unverified',detail:'待验证',requestId:null,updatedAt:null,proofDigest:null});api.start.mockImplementation(async()=>({state:'running',detail:'实际测试',requestId:'original',updatedAt:123,proofDigest:null}));
  view();await screen.findByText('待验证');expect(api.start).not.toHaveBeenCalled();fireEvent.click(screen.getByText('验证原生能力'));expect(screen.getByText(/可能计费/)).toBeTruthy();expect(api.start).not.toHaveBeenCalled();fireEvent.click(screen.getByText('取消'));expect(api.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('验证原生能力'));fireEvent.click(screen.getByText('确认实际调用并验证'));await waitFor(()=>expect(api.start).toHaveBeenCalledTimes(1));expect(api.start.mock.calls[0][0]).toMatchObject({target,requestId:expect.any(String)});
});
it('read-only config cannot start, and an original unknown receipt cannot be silently replaced',async()=>{
  api.status.mockResolvedValue({state:'unknown',detail:'原请求待核',requestId:'original',updatedAt:123,proofDigest:null});view(true);await screen.findByText('原请求待核');expect(screen.queryByText('验证原生能力')).toBeNull();expect(api.start).not.toHaveBeenCalled();cleanup();view(false);await screen.findByText('原请求待核');expect(screen.queryByText('验证原生能力')).toBeNull();
});
it('recovers the original request key only after a successful lookup confirms that start did not create it',async()=>{
  api.status.mockResolvedValue({state:'unverified',detail:'待验证',requestId:null,updatedAt:null,proofDigest:null});
  api.start.mockRejectedValueOnce(Error('原请求未受理'));
  api.receipt.mockRejectedValueOnce(Error('查询失败')).mockResolvedValueOnce(null);
  view();
  fireEvent.click(await screen.findByText('验证原生能力'));
  fireEvent.click(screen.getByText('确认实际调用并验证'));
  await screen.findByText('原请求未受理');
  const input=api.start.mock.calls[0][0];
  fireEvent.click(screen.getByText('查询原验证回执'));
  await screen.findByText('查询失败');
  expect(screen.queryByText('验证原生能力')).toBeNull();
  fireEvent.click(screen.getByText('查询原验证回执'));
  expect(await screen.findByText('验证原生能力')).toBeTruthy();
  expect(api.receipt.mock.calls).toEqual([[input],[input]]);
  expect(api.start).toHaveBeenCalledTimes(1);
});
it('starts an independent author probe only from its own explicit confirmation',async()=>{
  api.status.mockResolvedValue({state:'unverified',detail:'尚无只读资格',requestId:null,updatedAt:null,proofDigest:null});
  api.startAuthor.mockResolvedValue({state:'running',detail:'验证临时文件'});
  view();
  await screen.findByText('尚无只读资格');
  await waitFor(()=>expect(clients[0].getQueryData(['bots','native-author-profile',target])).toMatchObject({state:'unavailable'}));
  expect(screen.queryByText('验证作者文件权限')).toBeNull();
  api.status.mockResolvedValue({state:'verified',detail:'只读资格',requestId:'read-probe',updatedAt:123,proofDigest:null});
  api.authorStatus.mockResolvedValue({state:'unverified',detail:'作者文件动作待验证',requestId:null,updatedAt:null,proofDigest:null});
  await act(()=>clients[0].invalidateQueries({queryKey:['bots','native-profile',target]}));
  fireEvent.click(await screen.findByText('验证作者文件权限'));
  expect(api.startAuthor).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('确认实际调用并验证'));
  await waitFor(()=>expect(api.startAuthor).toHaveBeenCalledExactlyOnceWith({target,requestId:expect.any(String)}));
  expect(api.start).not.toHaveBeenCalled();
});
