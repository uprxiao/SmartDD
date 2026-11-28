import {useId,useLayoutEffect,useRef,useState,type KeyboardEvent} from 'react';
import {Popover} from '@base-ui/react/popover';
import {Clock} from 'lucide-react';
import './time-picker.css';

const hours=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
const minutes=Array.from({length:60},(_,i)=>String(i).padStart(2,'0'));
const periods=['AM','PM'] as const;
type Period=typeof periods[number];
type ClockParts={hour:string;minute:string;period:Period};
function splitTime(value:string):ClockParts{
  // An empty native input may be under editing. The picker offers a valid starting point,
  // but opening/dismissing it does not write a new time.
  const parsed=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(value), hour=parsed?Number(parsed[1]):9;
  return {hour:String(hour%12||12).padStart(2,'0'),minute:parsed?.[2]??'00',period:hour>=12?'PM':'AM'};
}
function joinTime({hour,minute,period}:ClockParts){return `${String(Number(hour)%12+(period==='PM'?12:0)).padStart(2,'0')}:${minute}`;}

function TimeColumn({label,values,value,onSelect}:{label:string;values:readonly string[];value:string;onSelect:(value:string)=>void}){
  const list=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const parent=list.current, item=parent?.querySelector<HTMLElement>('[aria-selected="true"]');
    if(!parent||!item)return;
    const top=item.offsetTop,bottom=top+item.offsetHeight;
    if(top<parent.scrollTop)parent.scrollTop=top;
    else if(bottom>parent.scrollTop+parent.clientHeight)parent.scrollTop=bottom-parent.clientHeight;
  },[value]);
  const keyboard=(event:KeyboardEvent<HTMLButtonElement>,index:number)=>{
    const last=values.length-1;
    const next=event.key==='ArrowDown'?Math.min(last,index+1):event.key==='ArrowUp'?Math.max(0,index-1):event.key==='Home'?0:event.key==='End'?last:null;
    if(next===null)return;
    event.preventDefault();onSelect(values[next]);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="option"]')[next]?.focus({preventScroll:true});
  };
  return <div className="schedule-time-column">
    <div className="schedule-time-column-label" aria-hidden="true">{label==='上午或下午'?'时段':label}</div>
    <div ref={list} className="schedule-time-options" role="listbox" aria-label={label}>
      {values.map((item,index)=><button type="button" key={item} role="option" aria-selected={item===value} tabIndex={item===value?0:-1} onClick={()=>onSelect(item)} onKeyDown={event=>keyboard(event,index)}>{item}</button>)}
    </div>
  </div>;
}

/** Keep the native time field's direct keyboard editing while replacing its rotating
 * Chromium picker. Both production and the prototype persist the same HH:mm string. */
export function ScheduleTimePicker({value,onChange,popupLayer=110}:{value:string;onChange:(value:string)=>void;popupLayer?:number}){
  const shell=useRef<HTMLDivElement>(null),triggerId=useId();
  const [open,setOpen]=useState(false),parts=splitTime(value);
  const update=(patch:Partial<ClockParts>)=>onChange(joinTime({...parts,...patch}));
  return <Popover.Root open={open} onOpenChange={setOpen} triggerId={triggerId}>
    <div className="schedule-time-shell" ref={shell}>
      <input className="schedule-time-input" aria-label="时间" type="time" value={value} onChange={event=>onChange(event.target.value)} onKeyDown={event=>{
        if(event.key==='F4'||(event.altKey&&event.key==='ArrowDown')){event.preventDefault();event.stopPropagation();setOpen(true);}
      }}/>
      <Popover.Trigger id={triggerId} type="button" className="schedule-time-trigger" aria-label="选择时间"><Clock size={15}/></Popover.Trigger>
    </div>
    <Popover.Portal>
      <Popover.Positioner anchor={shell} side="bottom" align="start" sideOffset={4} positionMethod="fixed" collisionPadding={12} className="schedule-time-positioner" style={{zIndex:popupLayer}}>
        <Popover.Popup className="schedule-time-popup" aria-label="选择执行时间">
          <div className="schedule-time-columns">
            <TimeColumn label="小时" values={hours} value={parts.hour} onSelect={hour=>update({hour})}/>
            <TimeColumn label="分钟" values={minutes} value={parts.minute} onSelect={minute=>update({minute})}/>
            <TimeColumn label="上午或下午" values={periods} value={parts.period} onSelect={period=>update({period:period as Period})}/>
          </div>
          <div className="schedule-time-actions"><span>{parts.hour}:{parts.minute} {parts.period}</span><Popover.Close type="button">完成</Popover.Close></div>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}
