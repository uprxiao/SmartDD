// @vitest-environment jsdom
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {NativeProfileProbe} from './native-profile-probe';
const api=vi.hoisted(()=>({status:vi.fn(),start:vi.fn(),receipt:vi.fn()}));
vi.mock('@renderer/lib/ipc',()=>({rpc:{botNativeProfile:api}}));
const target={kind:'profile' as const,profileId:'fixture-profile',model:'fixture-model',effort:'high'};
const clients:QueryClient[]=[];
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
