// One policy table for production schema/UI and the synthetic M16 prototype.
export const scheduleGraceOptions=Object.freeze([
  [0,'不补跑'],[10,'10 分钟'],[60,'1 小时'],[180,'3 小时'],[300,'5 小时'],[480,'8 小时'],[720,'12 小时'],
].map(option=>Object.freeze(option)));
export const scheduleGraceValues=Object.freeze(scheduleGraceOptions.map(([minutes])=>minutes));
export const defaultScheduleGrace=60;
