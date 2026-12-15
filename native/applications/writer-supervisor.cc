// Own the exact writer through host EOF. No protocol content goes into the
// receipt. The writer only gets standard streams, never the receipt handle.
#include "owned-tree.h"
#include <poll.h>
#include <signal.h>
#include <spawn.h>
#include <sys/wait.h>
extern char **environ;

static std::string identity(const proc_bsdinfo &p) {
 return "{\"pid\":"+std::to_string(p.pbi_pid)+",\"startedAt\":\"darwin-proc-v1:"+
   std::to_string(p.pbi_start_tvsec)+":"+std::to_string(p.pbi_start_tvusec)+"\"}";
}
static bool send_all(int fd,const char *data,size_t size) {
 while(size){
  const ssize_t n=write(fd,data,size);
  if(n<0&&errno==EINTR)continue;
  if(n<=0)return false;
  data+=n;size-=n;
 }
 return true;
}
int main(int argc,char **argv) {
 struct stat file={};
 proc_bsdinfo root={};
 if(argc!=3||argv[1][0]!='/'||argv[2][0]!='/'||getpgrp()!=getpid()||
    !inspect(getpid(),root)||fstat(3,&file)||!S_ISREG(file.st_mode)||file.st_uid!=getuid()||
    file.st_size||file.st_nlink!=1||(file.st_mode&0777)!=0600)return 1;
 int input[2];
 if(pipe(input))return 1;
 posix_spawn_file_actions_t actions;
 if(posix_spawn_file_actions_init(&actions)||posix_spawn_file_actions_adddup2(&actions,input[0],0)||
    posix_spawn_file_actions_addclose(&actions,3)||posix_spawn_file_actions_addclose(&actions,input[0])||
    posix_spawn_file_actions_addclose(&actions,input[1]))return 1;
 const char *args[]={"/usr/bin/sandbox-exec","-f",argv[1],argv[2],"exec-server","--listen","stdio",nullptr};
 pid_t child;
 const int error=posix_spawn(&child,args[0],&actions,nullptr,const_cast<char **>(args),environ);
 posix_spawn_file_actions_destroy(&actions);
 close(input[0]);
 if(error)return 1;
 signal(SIGPIPE,SIG_IGN);
 int status=0;
 bool eof=false;
 std::vector<TreeNode> nodes;
 for(;;){
  const pid_t ended=waitpid(child,&status,WNOHANG);
  if(ended<0&&errno==EINTR)continue;
  if(ended==child&&WIFSIGNALED(status))return 128+WTERMSIG(status);
  if(ended!=0)return ended==child&&WIFEXITED(status)&&WEXITSTATUS(status)?WEXITSTATUS(status):2;
  pollfd channel={0,POLLIN,0};
  const int ready=poll(&channel,1,200);
  if(ready<0&&errno==EINTR)continue;
  if(ready<0)break;
  if(!ready)continue;
  char buffer[16384];
  const ssize_t count=read(0,buffer,sizeof(buffer));
  if(count<0&&errno==EINTR)continue;
  if(count==0){
   // Reparenting of this supervisor on host death is expected.
   proc_bsdinfo current={};
   eof=inspect(getpid(),current)&&identity(current)==identity(root)&&owned_snapshot(current,nodes)&&
       nodes[0].children==std::vector<pid_t>{child};
   break;
  }
  if(count<0||!send_all(input[1],buffer,count))break;
 }
 close(input[1]);
 pid_t ended;
 do{ended=waitpid(child,&status,0);}while(ended<0&&errno==EINTR);
 if(!eof||ended!=child||!WIFEXITED(status)||WEXITSTATUS(status)!=0)return 3;
 std::string record="{\"schema\":1,\"exitCode\":0,\"root\":"+identity(root)+",\"descendants\":[";
 for(size_t i=1;i<nodes.size();i++){
  if(i>1)record+=",";
  record+=identity(nodes[i].identity);
 }
 record+="]}\n";
 return send_all(3,record.data(),record.size())&&fsync(3)==0?0:4;
}
