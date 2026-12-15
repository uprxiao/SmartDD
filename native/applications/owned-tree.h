#pragma once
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

struct TreeNode {proc_bsdinfo identity;std::vector<pid_t> children;};
static bool owned_snapshot(const proc_bsdinfo &root,std::vector<TreeNode> &nodes) {
 nodes={{root,{}}};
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
  if(!children_of(parent,children)||nodes.size()+children.size()>256)return false;
  nodes[index].children=children;
  for(const auto pid:children){
   proc_bsdinfo child={};
   if(!inspect(pid,child)||child.pbi_uid!=getuid()||child.pbi_ppid!=parent.pbi_pid)return false;
   for(const auto &seen:nodes)if(seen.identity.pbi_pid==child.pbi_pid)return false;
   nodes.push_back({child,{}});
  }
 }
 for(const auto &node:nodes){
  proc_bsdinfo after={};
  std::vector<pid_t> children;
  if(!inspect(node.identity.pbi_pid,after)||!same(node.identity,after)||after.pbi_uid!=getuid()||
     !children_of(after,children)||children!=node.children)return false;
 }
 return true;
}
