#!/usr/bin/env node
// fork 雷达采集：列出 GitHub 账号 fork 的上游仓库，与上次分析的状态对比，输出待分析清单。
// 用法：node scripts/fork-radar/collect.mjs [--account uprxiao] [--state docs/fork雷达/state.json] [--out <file>] [--mark]
//   --mark  把本次看到的上游 HEAD 记为已分析（日报写完后执行）。
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const args = process.argv.slice(2)
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : dflt
}
const account = opt('account', 'uprxiao')
const statePath = opt('state', 'docs/fork雷达/state.json')
const outPath = opt('out', null)
const mark = args.includes('--mark')

const query = `
query($login: String!, $cursor: String) {
  user(login: $login) {
    repositories(first: 100, after: $cursor, isFork: true, ownerAffiliations: OWNER) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name createdAt
        parent {
          nameWithOwner description pushedAt stargazerCount isArchived
          licenseInfo { spdxId }
          defaultBranchRef { name target { ... on Commit { oid committedDate } } }
          repositoryTopics(first: 10) { nodes { topic { name } } }
        }
      }
    }
  }
}`

function gh(argv) {
  return execFileSync('gh', argv, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

const repos = []
let cursor = null
do {
  const argv = ['api', 'graphql', '-f', `query=${query}`, '-F', `login=${account}`]
  if (cursor) argv.push('-F', `cursor=${cursor}`)
  const page = JSON.parse(gh(argv)).data.user.repositories
  for (const n of page.nodes) {
    if (!n.parent) continue
    const p = n.parent
    repos.push({
      upstream: p.nameWithOwner,
      fork: `${account}/${n.name}`,
      forkedAt: n.createdAt,
      description: p.description ?? '',
      stars: p.stargazerCount,
      license: p.licenseInfo?.spdxId ?? null,
      archived: p.isArchived,
      pushedAt: p.pushedAt,
      branch: p.defaultBranchRef?.name ?? null,
      head: p.defaultBranchRef?.target?.oid ?? null,
      headDate: p.defaultBranchRef?.target?.committedDate ?? null,
      topics: p.repositoryTopics.nodes.map((t) => t.topic.name),
    })
  }
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null
} while (cursor)

const state = existsSync(statePath)
  ? JSON.parse(readFileSync(statePath, 'utf8'))
  : { account, ignore: [], repos: {} }
const ignore = new Set(state.ignore ?? [])

const fresh = []
const updated = []
for (const r of repos) {
  if (ignore.has(r.upstream) || r.archived) continue
  const prev = state.repos[r.upstream]
  if (!prev) {
    fresh.push(r)
  } else if (r.head && prev.head !== r.head) {
    let commits = null
    try {
      const cmp = JSON.parse(gh(['api', `repos/${r.upstream}/compare/${prev.head}...${r.head}`, '--jq', '{ahead: .ahead_by}']))
      commits = cmp.ahead
    } catch {
      commits = null // 旧 SHA 被强推掉或接口失败，按全量更新处理
    }
    updated.push({ ...r, sinceHead: prev.head, sinceDate: prev.analyzedAt, commits })
  }
}

const result = {
  generatedAt: new Date().toISOString(),
  account,
  total: repos.length,
  ignored: repos.filter((r) => ignore.has(r.upstream)).length,
  fresh,
  updated: updated.sort((a, b) => (b.commits ?? 1e9) - (a.commits ?? 1e9)),
}

const text = JSON.stringify(result, null, 2)
if (outPath) writeFileSync(outPath, text + '\n')
else process.stdout.write(text + '\n')

if (mark) {
  const now = new Date().toISOString()
  for (const r of repos) {
    if (ignore.has(r.upstream)) continue
    state.repos[r.upstream] = { head: r.head, headDate: r.headDate, analyzedAt: now }
  }
  state.account = account
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n')
  process.stderr.write(`已记录 ${Object.keys(state.repos).length} 个上游的分析位置 → ${statePath}\n`)
}
