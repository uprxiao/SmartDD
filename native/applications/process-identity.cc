// Read-only identity probe for an explicit owned PID, or the kernel peer of an
// inherited host-owned Unix socket. Bounded owned-child inspection never lists
// global processes or inspects argv/environment.
// Explicit restore-owned-directory mode anchors a private store and atomically
// moves its original owned directory only if the target does not exist.
#include <libproc.h>
#include <sys/proc.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <unistd.h>
#include <algorithm>
#include <cerrno>
#include <climits>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
static bool inspect(pid_t pid, proc_bsdinfo &info) {
  info = {}; errno = 0;
  return proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, sizeof(info)) == sizeof(info)
    && info.pbi_pid == static_cast<unsigned>(pid) && info.pbi_start_tvsec != 0 && info.pbi_status != SZOMB;
}
static bool same(const proc_bsdinfo &a,const proc_bsdinfo &b) {
  return a.pbi_pid==b.pbi_pid && a.pbi_ppid==b.pbi_ppid && a.pbi_start_tvsec==b.pbi_start_tvsec && a.pbi_start_tvusec==b.pbi_start_tvusec;
}
static void birth(const proc_bsdinfo &info) {
  std::printf("\"darwin-proc-v1:%llu:%llu\"",static_cast<unsigned long long>(info.pbi_start_tvsec),static_cast<unsigned long long>(info.pbi_start_tvusec));
}
static std::string escaped(const char *value) {
  std::string out="\"";
  for(const unsigned char *p=reinterpret_cast<const unsigned char *>(value);*p;p++) {
    if(*p=='"'||*p=='\\') {out+='\\';out+=static_cast<char>(*p);} else if(*p<32) {char code[7];std::snprintf(code,sizeof(code),"\\u%04x",*p);out+=code;} else out+=static_cast<char>(*p);
  }
  return out+'"';
}
static int peer(int fd) {
  const char *unknown="{\"schema\":2,\"state\":\"unknown\"}";
  pid_t pid=0; socklen_t length=sizeof(pid); uid_t uid=0;gid_t gid=0;
  if(getsockopt(fd,SOL_LOCAL,LOCAL_PEERPID,&pid,&length)!=0 || length!=sizeof(pid) || pid<=0
    || getpeereid(fd,&uid,&gid)!=0 || uid!=getuid()) {std::puts(unknown);return 0;}
  std::vector<proc_bsdinfo> chain;
  for(pid_t next=pid;next>0&&chain.size()<64;) {
    proc_bsdinfo info={}; if(!inspect(next,info))break;
    for(const auto &old:chain)if(old.pbi_pid==info.pbi_pid){std::puts(unknown);return 0;}
    chain.push_back(info);next=static_cast<pid_t>(info.pbi_ppid);
  }
  char image[PROC_PIDPATHINFO_MAXSIZE]={},again[PROC_PIDPATHINFO_MAXSIZE]={};
  if(chain.empty()||proc_pidpath(pid,image,sizeof(image))<=0){std::puts(unknown);return 0;}
  for(const auto &old:chain){proc_bsdinfo current={};if(!inspect(old.pbi_pid,current)||!same(old,current)){std::puts(unknown);return 0;}}
  pid_t last=0;length=sizeof(last);
  if(getsockopt(fd,SOL_LOCAL,LOCAL_PEERPID,&last,&length)!=0 || last!=pid || proc_pidpath(pid,again,sizeof(again))<=0 || std::strcmp(image,again)!=0){std::puts(unknown);return 0;}
  std::printf("{\"schema\":2,\"state\":\"running\",\"uid\":%u,\"peer\":{\"pid\":%u,\"startedAt\":",uid,chain.front().pbi_pid);birth(chain.front());
  std::printf(",\"executable\":%s},\"ancestors\":[",escaped(image).c_str());
  for(size_t i=0;i<chain.size();i++){const auto &info=chain[i];std::printf("%s{\"pid\":%u,\"ppid\":%u,\"startedAt\":",i?",":"",info.pbi_pid,info.pbi_ppid);birth(info);std::printf("}");}
  std::puts("]}");return 0;
}
static bool components(const std::string &path,std::vector<std::string> &parts,bool absolute) {
  if(path.empty() || (path.front()=='/')!=absolute)return false;
  size_t at=absolute?1:0;
  while(at<path.size()){const auto end=path.find('/',at);const auto part=path.substr(at,end==std::string::npos?end:end-at);if(part.empty()||part=="."||part=="..")return false;parts.push_back(part);if(end==std::string::npos)return true;at=end+1;}
  return false;
}
static int walk(int anchor,const std::vector<std::string> &parts,size_t count,bool owned,bool privateMode=true) {
  int fd=dup(anchor);if(fd<0)return -1;
  for(size_t n=0;n<count;n++){int next=openat(fd,parts[n].c_str(),O_RDONLY|O_DIRECTORY|O_NOFOLLOW|O_CLOEXEC);close(fd);fd=next;if(fd<0)return -1;struct stat st={};if(fstat(fd,&st)!=0 || (owned&&(st.st_uid!=getuid()||(st.st_mode&(privateMode?0077:0022))))){close(fd);return -1;}}
  return fd;
}
static bool numeric(const char *value,unsigned long long &out){if(!value||!*value)return false;for(const char*p=value;*p;p++)if(*p<'0'||*p>'9')return false;char*end=nullptr;errno=0;out=strtoull(value,&end,10);return !errno&&end&&!*end;}
static bool discovery_route(const std::vector<std::string> &skill,const std::vector<std::string> &trash){
  if(skill.size()!=3||skill[0]!=".agents"||skill[1]!="skills"||skill[2].rfind("smartdd-",0)!=0||skill[2].size()>128||trash.size()!=6||trash[0]!=".agents"||trash[1]!="smartdd-runtime"||trash[2]!="trash"||trash[3].size()!=36||trash[4].size()!=64||trash[5]!="payload")return false;
  for(char c:skill[2])if(!((c>='a'&&c<='z')||(c>='0'&&c<='9')||c=='-'))return false;
  for(char c:trash[3])if(!((c>='a'&&c<='f')||(c>='0'&&c<='9')||c=='-'))return false;
  for(char c:trash[4])if(!((c>='a'&&c<='f')||(c>='0'&&c<='9')))return false;
  return true;
}
static int restore_owned(int argc,char **argv,bool discovery=false){
  const auto failed=[](const char*error){std::printf("{\"schema\":1,\"restored\":false,\"error\":\"%s\"}\n",error);return 0;};
  if(argc!=9)return failed("OWNERSHIP");std::vector<std::string> root,from,to;unsigned long long rootDev=0,rootIno=0,dev=0,ino=0;
  if(!components(argv[2],root,true)||!components(argv[3],from,false)||!components(argv[4],to,false)||!numeric(argv[5],rootDev)||!numeric(argv[6],rootIno)||!numeric(argv[7],dev)||!numeric(argv[8],ino))return failed("OWNERSHIP");
  if(discovery&&!discovery_route(from,to)&&!discovery_route(to,from))return failed("OWNERSHIP");
  int slash=open("/",O_RDONLY|O_DIRECTORY|O_CLOEXEC),base=slash<0?-1:walk(slash,root,root.size(),false);if(slash>=0)close(slash);if(base<0)return failed("OWNERSHIP");
  struct stat rs={};if(fstat(base,&rs)!=0||rs.st_uid!=getuid()||(rs.st_mode&(discovery?0022:0077))||static_cast<unsigned long long>(rs.st_dev)!=rootDev||rs.st_ino!=rootIno){close(base);return failed("OWNERSHIP");}
  int src=walk(base,from,from.size()-1,true,!discovery),dst=walk(base,to,to.size()-1,true,!discovery);close(base);if(src<0||dst<0){if(src>=0)close(src);if(dst>=0)close(dst);return failed("OWNERSHIP");}
  struct stat ss={};if(fstatat(src,from.back().c_str(),&ss,AT_SYMLINK_NOFOLLOW)!=0||!S_ISDIR(ss.st_mode)||ss.st_uid!=getuid()||static_cast<unsigned long long>(ss.st_dev)!=dev||ss.st_ino!=ino){close(src);close(dst);return failed("OWNERSHIP");}
  int status=renameatx_np(src,from.back().c_str(),dst,to.back().c_str(),RENAME_EXCL),error=errno;
  if(status==0&&(fsync(src)!=0||fsync(dst)!=0)){status=-1;error=EIO;}close(src);close(dst);
  if(status!=0)return failed(error==EEXIST||error==ENOTEMPTY?"EEXIST":error==EXDEV?"EXDEV":"OWNERSHIP");std::puts("{\"schema\":1,\"restored\":true}");return 0;
}

// Read-only metadata for a caller-owned, birth/image-bound explicit PID.
// Never enumerate processes, argv, env or file contents; report known SQLite vnodes only.
static int sqlite_files(int argc,char **argv) {
 const char *unknown="{\"schema\":3,\"state\":\"unknown\"}";
 if(argc!=5){std::puts(unknown);return 0;}
 char *end=nullptr;errno=0;long parsed=std::strtol(argv[2],&end,10);
 if(errno||!end||*end||parsed<1||parsed>INT_MAX||argv[4][0]!='/'){std::puts(unknown);return 0;}
 const pid_t pid=static_cast<pid_t>(parsed);proc_bsdinfo before={},after={};
 if(!inspect(pid,before)){std::puts(errno==ESRCH?"{\"schema\":3,\"state\":\"stopped\"}":unknown);return 0;}
 char expectedBirth[128]={},image[PROC_PIDPATHINFO_MAXSIZE]={},again[PROC_PIDPATHINFO_MAXSIZE]={};
 std::snprintf(expectedBirth,sizeof(expectedBirth),"darwin-proc-v1:%llu:%llu",static_cast<unsigned long long>(before.pbi_start_tvsec),static_cast<unsigned long long>(before.pbi_start_tvusec));
 if(before.pbi_uid!=getuid()||std::strcmp(expectedBirth,argv[3])!=0||proc_pidpath(pid,image,sizeof(image))<=0||std::strcmp(image,argv[4])!=0){std::puts(unknown);return 0;}
 int need=proc_pidinfo(pid,PROC_PIDLISTFDS,0,nullptr,0);
 if(need<0||need>static_cast<int>(8192*sizeof(proc_fdinfo))){std::puts(unknown);return 0;}
 std::vector<proc_fdinfo> descriptors(static_cast<size_t>(need)/sizeof(proc_fdinfo)+64);
 int got=proc_pidinfo(pid,PROC_PIDLISTFDS,0,descriptors.data(),static_cast<int>(descriptors.size()*sizeof(proc_fdinfo)));
 if(got<0||got%sizeof(proc_fdinfo)||got>=static_cast<int>(descriptors.size()*sizeof(proc_fdinfo))){std::puts(unknown);return 0;}
 struct Metadata {std::string path;unsigned long long dev,ino;};std::vector<Metadata> files;
 for(size_t index=0;index<static_cast<size_t>(got)/sizeof(proc_fdinfo);index++) {
  const auto &fd=descriptors[index];if(fd.proc_fdtype!=PROX_FDTYPE_VNODE)continue;
  vnode_fdinfowithpath node={};
  if(proc_pidfdinfo(pid,fd.proc_fd,PROC_PIDFDVNODEPATHINFO,&node,sizeof(node))!=sizeof(node))continue;
  const char *path=node.pvip.vip_path;if(!std::memchr(path,0,sizeof(node.pvip.vip_path))||path[0]!='/')continue;
  const char *name=std::strrchr(path,'/');if(!name)continue;name++;
  bool known=false;for(const char *allowed:{"state_5.sqlite","logs_2.sqlite","goals_1.sqlite","memories_1.sqlite","queue_1.sqlite","memories_v2_1.sqlite","thread_history_1.sqlite"})if(std::strcmp(name,allowed)==0)known=true;
  const auto &st=node.pvip.vip_vi.vi_stat;if(!known||(st.vst_mode&S_IFMT)!=S_IFREG)continue;
  Metadata item{path,static_cast<unsigned long long>(st.vst_dev),static_cast<unsigned long long>(st.vst_ino)};
  bool duplicate=false;for(const auto &old:files)if(old.path==item.path&&old.dev==item.dev&&old.ino==item.ino)duplicate=true;
  if(!duplicate)files.push_back(item);if(files.size()>256){std::puts(unknown);return 0;}
 }
 if(!inspect(pid,after)||!same(before,after)||proc_pidpath(pid,again,sizeof(again))<=0||std::strcmp(image,again)!=0){std::puts(unknown);return 0;}
 std::printf("{\"schema\":3,\"state\":\"running\",\"pid\":%u,\"startedAt\":",before.pbi_pid);birth(before);
 std::printf(",\"executable\":%s,\"files\":[",escaped(image).c_str());
 for(size_t i=0;i<files.size();i++){const auto &f=files[i];std::printf("%s{\"path\":%s,\"dev\":\"%llu\",\"ino\":\"%llu\"}",i?",":"",escaped(f.path.c_str()).c_str(),f.dev,f.ino);}
 std::puts("]}");return 0;
}


// Bounded descent from a caller-owned exact launch identity. Never enumerate
// global PIDs or inspect argv/environment. Stop descending at the expected image.
static int owned_native_child(int argc,char **argv) {
 const char *unknown="{\"schema\":4,\"state\":\"unknown\"}";
 if(argc!=5){std::puts(unknown);return 0;}
 char *end=nullptr;errno=0;long parsed=std::strtol(argv[2],&end,10);
 if(errno||!end||*end||parsed<1||parsed>INT_MAX||argv[4][0]!='/'){std::puts(unknown);return 0;}
 struct Node {proc_bsdinfo identity;unsigned depth;};std::vector<Node> nodes;
 proc_bsdinfo root={};if(!inspect(static_cast<pid_t>(parsed),root)){std::puts(errno==ESRCH?"{\"schema\":4,\"state\":\"stopped\"}":unknown);return 0;}
 char rootBirth[128]={};std::snprintf(rootBirth,sizeof(rootBirth),"darwin-proc-v1:%llu:%llu",static_cast<unsigned long long>(root.pbi_start_tvsec),static_cast<unsigned long long>(root.pbi_start_tvusec));
 if(root.pbi_uid!=getuid()||std::strcmp(rootBirth,argv[3])!=0){std::puts(unknown);return 0;}
 nodes.push_back({root,0});std::vector<proc_bsdinfo> matches;
 for(size_t i=0;i<nodes.size();i++) {
  const auto node=nodes[i];char image[PROC_PIDPATHINFO_MAXSIZE]={};
  if(proc_pidpath(node.identity.pbi_pid,image,sizeof(image))<=0){std::puts(unknown);return 0;}
  if(std::strcmp(image,argv[4])==0){matches.push_back(node.identity);continue;}
  if(node.depth>=12){std::puts(unknown);return 0;}
  pid_t children[65]={};errno=0;int count=proc_listchildpids(node.identity.pbi_pid,children,sizeof(children));
  if(count<0||(count==0&&errno)||count>=65){std::puts(unknown);return 0;}
  for(size_t c=0;c<static_cast<size_t>(count);c++) {
   if(children[c]<=0)continue;proc_bsdinfo child={};
   if(!inspect(children[c],child)||child.pbi_ppid!=node.identity.pbi_pid||child.pbi_uid!=getuid()){std::puts(unknown);return 0;}
   for(const auto &old:nodes)if(old.identity.pbi_pid==child.pbi_pid){std::puts(unknown);return 0;}
   if(nodes.size()>=64){std::puts(unknown);return 0;}nodes.push_back({child,node.depth+1});
  }
 }
 if(matches.size()!=1){std::puts(unknown);return 0;}
 // Recheck every visited identity and parent relation after traversal. New peers
 // can only cause a later call to refuse; they never grant a different target.
 for(const auto &node:nodes){proc_bsdinfo after={};if(!inspect(node.identity.pbi_pid,after)||!same(node.identity,after)||after.pbi_uid!=getuid()){std::puts(unknown);return 0;}}
 char finalImage[PROC_PIDPATHINFO_MAXSIZE]={};const auto &target=matches[0];
 if(proc_pidpath(target.pbi_pid,finalImage,sizeof(finalImage))<=0||std::strcmp(finalImage,argv[4])!=0){std::puts(unknown);return 0;}
 std::printf("{\"schema\":4,\"state\":\"running\",\"rootPid\":%u,\"rootStartedAt\":",root.pbi_pid);birth(root);
 std::printf(",\"pid\":%u,\"startedAt\":",target.pbi_pid);birth(target);std::printf(",\"executable\":%s}\n",escaped(finalImage).c_str());return 0;
}

// An explicit host-created detached process group only. No global PID/argv scan.
static int owned_group(int argc,char **argv) {
 const char *unknown="{\"schema\":5,\"state\":\"unknown\"}";
 if(argc!=4){std::puts(unknown);return 0;}char *end=nullptr;errno=0;long pid=std::strtol(argv[2],&end,10);
 if(errno||!end||*end||pid<1||pid>INT_MAX){std::puts(unknown);return 0;}
 proc_bsdinfo root={};bool live=inspect(static_cast<pid_t>(pid),root);const int rootError=errno;
 if(live){char stamp[128]={};std::snprintf(stamp,sizeof(stamp),"darwin-proc-v1:%llu:%llu",static_cast<unsigned long long>(root.pbi_start_tvsec),static_cast<unsigned long long>(root.pbi_start_tvusec));if(root.pbi_uid!=getuid()||root.pbi_pgid!=pid||std::strcmp(stamp,argv[3])!=0){std::puts(unknown);return 0;}}
 else if(rootError!=ESRCH){std::puts(unknown);return 0;}
 pid_t ids[257]={};errno=0;int n=proc_listpgrppids(static_cast<pid_t>(pid),ids,sizeof(ids));if(n<0||(n==0&&errno)||n>=257){std::puts(unknown);return 0;}
 std::vector<proc_bsdinfo> group;
 for(int i=0;i<n;i++){proc_bsdinfo member={};if(!inspect(ids[i],member)||member.pbi_uid!=getuid()||member.pbi_pgid!=pid){std::puts(unknown);return 0;}group.push_back(member);}
 for(const auto &before:group){proc_bsdinfo after={};if(!inspect(before.pbi_pid,after)||!same(before,after)||after.pbi_pgid!=pid){std::puts(unknown);return 0;}}
 pid_t again[257]={};errno=0;int last=proc_listpgrppids(static_cast<pid_t>(pid),again,sizeof(again));if(last!=n||(last==0&&errno)){std::puts(unknown);return 0;}for(int i=0;i<n;i++){bool found=false;for(int j=0;j<n;j++)if(ids[i]==again[j])found=true;if(!found){std::puts(unknown);return 0;}}
 std::printf("{\"schema\":5,\"state\":\"%s\",\"rootPid\":%ld,\"rootStartedAt\":%s,\"processes\":[",group.empty()?"stopped":"running",pid,escaped(argv[3]).c_str());
 for(size_t i=0;i<group.size();i++){std::printf("%s{\"pid\":%u,\"startedAt\":",i?",":"",group[i].pbi_pid);birth(group[i]);std::printf("}");}std::puts("]}");return 0;
}

// Check one explicit host-owned tree, including children in other process
// groups. Verify the root's birth and resample every parent before returning.
static int owned_tree(int argc,char **argv) {
 const auto unknown=[](){std::puts("{\"schema\":7,\"state\":\"unknown\"}");return 0;};
 if(argc!=4)return unknown();
 char *end=nullptr;
 errno=0;
 const long pid=std::strtol(argv[2],&end,10);
 if(errno||!end||*end||pid<1||pid>INT_MAX)return unknown();
 proc_bsdinfo root={};
 if(!inspect(static_cast<pid_t>(pid),root)||root.pbi_uid!=getuid())return unknown();
 char stamp[128]={};
 std::snprintf(stamp,sizeof(stamp),"darwin-proc-v1:%llu:%llu",
   static_cast<unsigned long long>(root.pbi_start_tvsec),static_cast<unsigned long long>(root.pbi_start_tvusec));
 if(std::strcmp(stamp,argv[3])!=0)return unknown();
 struct TreeNode {proc_bsdinfo identity;std::vector<pid_t> children;};
 std::vector<TreeNode> nodes={{root,{}}};
 auto children_of=[](const proc_bsdinfo &parent,std::vector<pid_t> &children){
  pid_t pids[257]={};
  errno=0;
  const int count=proc_listchildpids(parent.pbi_pid,pids,sizeof(pids));
  if(count<0||(count==0&&errno)||count>=257)return false;
  children.assign(pids,pids+count);
  std::sort(children.begin(),children.end());
  return children.empty()||children.front()>0;
 };
 for(size_t index=0;index<nodes.size();index++){
  const proc_bsdinfo parent=nodes[index].identity;
  std::vector<pid_t> children;
  if(!children_of(parent,children)||nodes.size()+children.size()>256)return unknown();
  nodes[index].children=children;
  for(const auto pid:children){
   proc_bsdinfo child={};
   if(!inspect(pid,child)||child.pbi_uid!=getuid()||child.pbi_ppid!=parent.pbi_pid)return unknown();
   for(const auto &seen:nodes)if(seen.identity.pbi_pid==child.pbi_pid)return unknown();
   nodes.push_back({child,{}});
  }
 }
 for(const auto &node:nodes){
  proc_bsdinfo after={};
  std::vector<pid_t> children;
  if(!inspect(node.identity.pbi_pid,after)||!same(node.identity,after)||after.pbi_uid!=getuid()||
     !children_of(after,children)||children!=node.children)return unknown();
 }
 std::printf("{\"schema\":7,\"state\":\"observed\",\"rootPid\":%ld,\"rootStartedAt\":%s,\"descendants\":[",pid,escaped(argv[3]).c_str());
 for(size_t index=1;index<nodes.size();index++){
  if(index>1)std::putchar(',');
  std::printf("{\"pid\":%u,\"startedAt\":",nodes[index].identity.pbi_pid);
  birth(nodes[index].identity);std::putchar('}');
 }
 std::puts("]}");
 return 0;
}
enum class IdentityState { Running, Stopped, Unknown };
struct IdentityObservation { IdentityState state; proc_bsdinfo info; };
// Same kernel read and failure classification for both the single and batched
// observation paths. No process discovery or inspection beyond explicit PIDs.
static IdentityObservation observe_pid(int requested) {
  proc_bsdinfo info = {}; errno = 0;
  int n = proc_pidinfo(requested, PROC_PIDTBSDINFO, 0, &info, sizeof(info));
  if (n != sizeof(info)) return {errno == ESRCH ? IdentityState::Stopped : IdentityState::Unknown, {}};
  if (info.pbi_pid != requested || info.pbi_start_tvsec == 0) return {IdentityState::Unknown, {}};
  if (info.pbi_status == SZOMB) return {IdentityState::Stopped, {}};
  return {IdentityState::Running, info};
}
static bool valid_birth(const char *value) {
  const std::string s(value);
  const std::string prefix = "darwin-proc-v1:";
  if (s.size() > 128 || s.rfind(prefix,0) != 0) return false;
  const auto sep = s.find(':',prefix.size());
  if (sep == std::string::npos || sep == prefix.size() || sep+1 == s.size() || s[prefix.size()] == '0') return false;
  for (size_t i=prefix.size(); i<s.size(); ++i) if (i!=sep&&(s[i]<'0'||s[i]>'9')) return false;
  return true;
}
static int observe_owned_identities(int argc, char **argv) {
  const auto unknown=[](){std::puts("{\"schema\":6,\"state\":\"unknown\"}");return 0;};
  if(argc<4 || (argc-2)%2 || (argc-2)/2>64) return unknown();
  struct Request { int pid; const char *expected; };
  std::vector<Request> requests;
  for(int at=2;at<argc;at+=2){
    unsigned long long pid=0;
    if(!numeric(argv[at],pid)||pid<1||pid>INT_MAX||!valid_birth(argv[at+1]))return unknown();
    requests.push_back({static_cast<int>(pid),argv[at+1]});
  }
  std::printf("{\"schema\":6,\"state\":\"observed\",\"entries\":[");
  for(size_t i=0;i<requests.size();++i){
    const auto &r=requests[i];const auto observed=observe_pid(r.pid);
    const char *state="unknown";
    if(observed.state==IdentityState::Stopped)state="stopped";
    else if(observed.state==IdentityState::Running){
      char actual[128]={};
      std::snprintf(actual,sizeof(actual),"darwin-proc-v1:%llu:%llu",static_cast<unsigned long long>(observed.info.pbi_start_tvsec),static_cast<unsigned long long>(observed.info.pbi_start_tvusec));
      state=std::strcmp(actual,r.expected)==0?"running":"stopped";
    }
    std::printf("%s{\"pid\":%d,\"startedAt\":%s,\"state\":\"%s\"}",i?",":"",r.pid,escaped(r.expected).c_str(),state);
  }
  std::puts("]}");return 0;
}
int main(int argc, char **argv) {
  if(argc>=2&&std::strcmp(argv[1],"--observe-owned-identities")==0)return observe_owned_identities(argc,argv);
  if(argc>=2&&std::strcmp(argv[1],"--owned-process-group")==0)return owned_group(argc,argv);
  if(argc>=2&&std::strcmp(argv[1],"--owned-process-tree")==0)return owned_tree(argc,argv);
  if(argc>=2&&std::strcmp(argv[1],"--owned-native-child")==0)return owned_native_child(argc,argv);
  if(argc>=2&&std::strcmp(argv[1],"--sqlite-files")==0)return sqlite_files(argc,argv);
  if(argc>=2&&std::strcmp(argv[1],"--restore-owned-directory")==0)return restore_owned(argc,argv);
  if(argc>=2&&std::strcmp(argv[1],"--move-discovery-directory")==0)return restore_owned(argc,argv,true);
  char *end = nullptr; errno = 0;
  if(argc==3 && std::strcmp(argv[1],"--peer-fd")==0) {
    long fd=std::strtol(argv[2],&end,10);
    if(errno||!end||*end||fd<3||fd>INT_MAX){std::puts("{\"schema\":2,\"state\":\"unknown\"}");return 0;}
    return peer(static_cast<int>(fd));
  }
  long requested = argc == 2 ? std::strtol(argv[1], &end, 10) : 0;
  if (argc != 2 || errno || !end || *end || requested < 1 || requested > INT_MAX) {
    std::puts("{\"schema\":1,\"state\":\"unknown\"}"); return 0;
  }
  const auto observed=observe_pid(static_cast<int>(requested));
  if (observed.state != IdentityState::Running) {
    std::puts(observed.state==IdentityState::Stopped ? "{\"schema\":1,\"state\":\"stopped\"}" : "{\"schema\":1,\"state\":\"unknown\"}"); return 0;
  }
  std::printf("{\"schema\":1,\"state\":\"running\",\"pid\":%u,\"startedAt\":",observed.info.pbi_pid);birth(observed.info);std::puts("}");
  return 0;
}
