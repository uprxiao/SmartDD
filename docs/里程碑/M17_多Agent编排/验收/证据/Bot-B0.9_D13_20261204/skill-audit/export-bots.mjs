import {botLibraryDefinitions,botFirstTemplates} from '/Users/liubu/hx/4.uprxiao/SmartDD/prototypes/m6-codex/src/project-bot-model.mjs';import {officialMethods,fixtureSkills,inventories} from '/Users/liubu/hx/4.uprxiao/SmartDD/prototypes/m6-codex/src/m17-fixtures.mjs';
const bots=botLibraryDefinitions(),teams=botFirstTemplates();
console.log(JSON.stringify({officialMethods,fixtureSkills:[...fixtureSkills],profiles:inventories.full.profiles,bots,teams:teams.map(({id,name,definitionIds})=>({id,name,definitionIds}))},null,2))
