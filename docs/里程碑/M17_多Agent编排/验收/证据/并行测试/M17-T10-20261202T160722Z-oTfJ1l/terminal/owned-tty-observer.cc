// Isolated R8 research observer. Only direct host-owned, still-live PTY leader
// with exact birth and controlling TTY. Never enumerate global processes,
// signal, read argv/env, or query a TTY after leader identity is unavailable.
#include <libproc.h>
#include <sys/proc.h>
#include <sys/proc_info.h>
#include <unistd.h>
#include <cerrno>
#include <climits>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <algorithm>
#include <vector>
static int unknown(const char* why) {std::printf("{\"schema\":1,\"state\":\"unknown\",\"reason\":\"%s\"}\n",why);return 0;}
static bool inspect(pid_t pid,proc_bsdinfo& b){
 b={};return pid>0&&proc_pidinfo(pid,PROC_PIDTBSDINFO,0,&b,sizeof(b))==sizeof(b)&&b.pbi_pid==static_cast<unsigned>(pid)&&b.pbi_uid==getuid()&&b.pbi_start_tvsec!=0&&b.pbi_status!=SZOMB;
}
static void stamp(const proc_bsdinfo& b,char(&buffer)[128]){
 std::snprintf(buffer,sizeof(buffer),"darwin-proc-v1:%llu:%llu",static_cast<unsigned long long>(b.pbi_start_tvsec),static_cast<unsigned long long>(b.pbi_start_tvusec));
}
static bool same(const proc_bsdinfo&a,const proc_bsdinfo&b){
 return a.pbi_pid==b.pbi_pid&&a.pbi_ppid==b.pbi_ppid&&a.pbi_uid==b.pbi_uid&&a.pbi_start_tvsec==b.pbi_start_tvsec&&a.pbi_start_tvusec==b.pbi_start_tvusec&&a.pbi_pgid==b.pbi_pgid&&a.e_tdev==b.e_tdev&&a.e_tpgid==b.e_tpgid;
}
static bool root_now(pid_t pid,const char* expected,proc_bsdinfo& root){
 if(!inspect(pid,root)||root.pbi_ppid!=static_cast<unsigned>(getppid())||root.pbi_pgid!=static_cast<unsigned>(pid)||getsid(pid)!=pid||root.e_tdev==0||root.e_tdev==UINT_MAX||root.e_tpgid==0||root.e_tpgid==UINT_MAX)return false;
 char actual[128]={};stamp(root,actual);return std::strcmp(actual,expected)==0;
}
static bool scoped_ids(uint32_t tty,std::vector<pid_t>& ids){
 pid_t buffer[129]={};errno=0;
 const int bytes=proc_listpids(PROC_TTY_ONLY,tty,buffer,sizeof(buffer));
 if(bytes<=0||bytes>=static_cast<int>(sizeof(buffer))||bytes%sizeof(pid_t))return false;
 ids.assign(buffer,buffer+bytes/sizeof(pid_t));
 ids.erase(std::remove(ids.begin(),ids.end(),0),ids.end());
 std::sort(ids.begin(),ids.end());
 return !ids.empty()&&std::adjacent_find(ids.begin(),ids.end())==ids.end();
}
int main(int argc,char** argv){
 if(argc!=3)return unknown("args");
 char* end=nullptr;errno=0;const long requested=std::strtol(argv[1],&end,10);
 if(errno||!end||*end||requested<=0||requested>INT_MAX)return unknown("pid");
 const pid_t pid=static_cast<pid_t>(requested);
 proc_bsdinfo root={};
 if(!root_now(pid,argv[2],root))return unknown("exact-live-owner-unavailable");
 std::vector<pid_t> ids;
 if(!scoped_ids(root.e_tdev,ids)||std::find(ids.begin(),ids.end(),pid)==ids.end())return unknown("tty-members-unavailable");
 std::vector<proc_bsdinfo> members;
 for(const pid_t member:ids){
   proc_bsdinfo b={};
   if(!inspect(member,b)||b.e_tdev!=root.e_tdev||b.e_tpgid!=root.e_tpgid||getsid(member)!=pid)return unknown("tty-membership-changed");
   members.push_back(b);
 }
 for(const auto& before:members){
   proc_bsdinfo after={};
   if(!inspect(before.pbi_pid,after)||getsid(after.pbi_pid)!=pid||!same(before,after))return unknown("member-identity-changed");
 }
 std::vector<pid_t> repeated;proc_bsdinfo root_again={};
 if(!root_now(pid,argv[2],root_again)||!same(root,root_again)||!scoped_ids(root.e_tdev,repeated)||repeated!=ids)return unknown("tty-snapshot-changed");
 // Explicitly not an all-session/descendant drain proof. Snapshot of current
 // controlling-tty members while the exact live shell leader is established.
 std::printf("{\"schema\":1,\"state\":\"observed_live_tty\",\"scope\":\"live-controlling-tty-members-only\",\"rootPid\":%d,\"rootBirth\":\"%s\",\"sessionId\":%d,\"ttyDev\":%u,\"foregroundPgid\":%u,\"members\":[",pid,argv[2],pid,root.e_tdev,root.e_tpgid);
 for(size_t i=0;i<members.size();++i){const auto& m=members[i];char b[128]={};stamp(m,b);std::printf("%s{\"pid\":%u,\"ppid\":%u,\"birth\":\"%s\",\"sessionId\":%d,\"pgid\":%u,\"ttyDev\":%u}",i?",":"",m.pbi_pid,m.pbi_ppid,b,pid,m.pbi_pgid,m.e_tdev);}
 std::puts("]}");return 0;
}
