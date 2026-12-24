import { useState } from "react";
import { SmilePlus } from "lucide-react";

const EMOJIS = ["😀", "👍", "❤️", "🎉", "🙏", "✅", "😊", "👀", "😂", "🎯", "🚀", "👏", "🔥", "💡", "💪", "📌"];

export function BoardUpdateEmojiPicker({ disabled, label, choose }:{
  disabled:boolean;
  label:"Update emojis" | "Reply emojis";
  choose:(emoji:string)=>void;
}){
  const [open,setOpen]=useState(false);
  return <div className="bu-reply-emoji">
    <button type="button" className="bu-secondary" disabled={disabled} aria-expanded={open} onMouseDown={event=>event.preventDefault()} onClick={()=>setOpen(value=>!value)}><SmilePlus size={16} aria-hidden="true"/> Emoji</button>
    {open&&<div className="bu-composer-tools" role="group" aria-label={label}>{EMOJIS.map(emoji=><button className="bu-secondary" type="button" key={emoji} disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>{choose(emoji);setOpen(false);}}>{emoji}</button>)}</div>}
  </div>;
}
