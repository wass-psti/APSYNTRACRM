import { useEffect, useMemo, useRef, useState } from "react";
import { Search, SmilePlus } from "lucide-react";

/** Revision 148: the reference emoji picker — category tabs, a search field,
 * the emoji grid and the name of the emoji under the pointer. */
type Entry = readonly [emoji: string, name: string];
const CATEGORIES: readonly { id: string; label: string; entries: readonly Entry[] }[] = [
  { id: "frequent", label: "Frequently used", entries: [
    ["👍", "thumbs up"], ["❤️", "red heart"], ["😀", "grinning face"], ["🎉", "party popper"], ["🙏", "folded hands"],
    ["✅", "check mark"], ["😂", "face with tears of joy"], ["🔥", "fire"]] },
  { id: "smileys", label: "Smileys & People", entries: [
    ["😀", "grinning face"], ["😃", "grinning face with big eyes"], ["😄", "grinning face with smiling eyes"], ["😁", "beaming face"],
    ["😆", "grinning squinting face"], ["😅", "grinning face with sweat"], ["🤣", "rolling on the floor laughing"], ["😂", "face with tears of joy"],
    ["🙂", "slightly smiling face"], ["😉", "winking face"], ["😊", "smiling face with smiling eyes"], ["😇", "smiling face with halo"],
    ["🥰", "smiling face with hearts"], ["😍", "smiling face with heart eyes"], ["🤩", "star struck"], ["😘", "face blowing a kiss"],
    ["😋", "face savoring food"], ["😛", "face with tongue"], ["😜", "winking face with tongue"], ["🤑", "money mouth face"],
    ["🤗", "hugging face"], ["🤔", "thinking face"], ["🤐", "zipper mouth face"], ["😐", "neutral face"],
    ["😏", "smirking face"], ["😒", "unamused face"], ["🙄", "face with rolling eyes"], ["😬", "grimacing face"],
    ["😌", "relieved face"], ["😔", "pensive face"], ["😴", "sleeping face"], ["😷", "face with medical mask"],
    ["🤒", "face with thermometer"], ["🥳", "partying face"], ["😎", "smiling face with sunglasses"], ["🤓", "nerd face"],
    ["😕", "confused face"], ["😟", "worried face"], ["😮", "face with open mouth"], ["😲", "astonished face"],
    ["🥺", "pleading face"], ["😢", "crying face"], ["😭", "loudly crying face"], ["😱", "face screaming in fear"],
    ["😤", "face with steam from nose"], ["😡", "pouting face"], ["👋", "waving hand"], ["👌", "ok hand"],
    ["✌️", "victory hand"], ["🤞", "crossed fingers"], ["👍", "thumbs up"], ["👎", "thumbs down"],
    ["👏", "clapping hands"], ["🙌", "raising hands"], ["🤝", "handshake"], ["🙏", "folded hands"],
    ["💪", "flexed biceps"], ["👀", "eyes"], ["🧠", "brain"], ["🫡", "saluting face"]] },
  { id: "nature", label: "Animals & Nature", entries: [
    ["🐶", "dog face"], ["🐱", "cat face"], ["🦊", "fox"], ["🐻", "bear"], ["🐼", "panda"], ["🦁", "lion"],
    ["🐯", "tiger face"], ["🐮", "cow face"], ["🐵", "monkey face"], ["🐔", "chicken"], ["🐧", "penguin"], ["🐝", "honeybee"],
    ["🦋", "butterfly"], ["🌸", "cherry blossom"], ["🌻", "sunflower"], ["🌳", "deciduous tree"], ["🌵", "cactus"], ["🍀", "four leaf clover"],
    ["🌈", "rainbow"], ["⭐", "star"], ["☀️", "sun"], ["🌙", "crescent moon"], ["⚡", "high voltage"], ["❄️", "snowflake"]] },
  { id: "food", label: "Food & Drink", entries: [
    ["🍎", "red apple"], ["🍌", "banana"], ["🍇", "grapes"], ["🍓", "strawberry"], ["🥭", "mango"], ["🍍", "pineapple"],
    ["🍕", "pizza"], ["🍔", "hamburger"], ["🍟", "french fries"], ["🌮", "taco"], ["🍜", "steaming bowl"], ["🍣", "sushi"],
    ["🍚", "cooked rice"], ["🍰", "shortcake"], ["🎂", "birthday cake"], ["🍩", "doughnut"], ["🍪", "cookie"], ["☕", "hot beverage"],
    ["🍵", "teacup"], ["🧋", "bubble tea"], ["🥤", "cup with straw"], ["🍺", "beer mug"], ["🥂", "clinking glasses"], ["🍽️", "fork and knife with plate"]] },
  { id: "activity", label: "Activities", entries: [
    ["⚽", "soccer ball"], ["🏀", "basketball"], ["🏐", "volleyball"], ["🎾", "tennis"], ["🏓", "ping pong"], ["🏆", "trophy"],
    ["🥇", "first place medal"], ["🎯", "bullseye"], ["🎮", "video game"], ["🎲", "game die"], ["🎨", "artist palette"], ["🎤", "microphone"],
    ["🎧", "headphone"], ["🎸", "guitar"], ["🎬", "clapper board"], ["🎉", "party popper"], ["🎊", "confetti ball"], ["🎁", "wrapped gift"]] },
  { id: "travel", label: "Travel & Places", entries: [
    ["🚗", "automobile"], ["🚕", "taxi"], ["🚌", "bus"], ["🚚", "delivery truck"], ["🚛", "articulated lorry"], ["⛽", "fuel pump"],
    ["🚲", "bicycle"], ["🛵", "motor scooter"], ["✈️", "airplane"], ["🚀", "rocket"], ["🚢", "ship"], ["🏠", "house"],
    ["🏢", "office building"], ["🏭", "factory"], ["🏥", "hospital"], ["🏫", "school"], ["🗺️", "world map"], ["📍", "round pushpin"]] },
  { id: "objects", label: "Objects", entries: [
    ["💡", "light bulb"], ["📌", "pushpin"], ["📎", "paperclip"], ["📝", "memo"], ["📄", "page facing up"], ["📁", "file folder"],
    ["📅", "calendar"], ["⏰", "alarm clock"], ["⌛", "hourglass done"], ["💻", "laptop"], ["🖥️", "desktop computer"], ["📱", "mobile phone"],
    ["☎️", "telephone"], ["📧", "e-mail"], ["📦", "package"], ["🔒", "locked"], ["🔑", "key"], ["🛠️", "hammer and wrench"],
    ["🔧", "wrench"], ["📊", "bar chart"], ["📈", "chart increasing"], ["📉", "chart decreasing"], ["💰", "money bag"], ["🧾", "receipt"]] },
  { id: "symbols", label: "Symbols", entries: [
    ["✅", "check mark button"], ["✔️", "check mark"], ["❌", "cross mark"], ["⚠️", "warning"], ["❗", "exclamation mark"], ["❓", "question mark"],
    ["💯", "hundred points"], ["🔴", "red circle"], ["🟠", "orange circle"], ["🟡", "yellow circle"], ["🟢", "green circle"], ["🔵", "blue circle"],
    ["⬆️", "up arrow"], ["⬇️", "down arrow"], ["➡️", "right arrow"], ["⬅️", "left arrow"], ["🔁", "repeat button"], ["🆕", "new button"],
    ["🆗", "ok button"], ["🔔", "bell"], ["💬", "speech balloon"], ["❤️", "red heart"], ["💙", "blue heart"], ["💚", "green heart"]] }
];

export function BoardUpdateEmojiPicker({ disabled, label, choose }:{
  disabled:boolean;
  label:"Update emojis" | "Reply emojis";
  choose:(emoji:string)=>void;
}){
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState(CATEGORIES[0].id);
  const [hover,setHover]=useState<Entry|null>(null);
  const holder=useRef<HTMLDivElement>(null);
  const search=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(!open)return;
    search.current?.focus({preventScroll:true});
    const away=(event:PointerEvent)=>{if(!holder.current?.contains(event.target as Node))setOpen(false);};
    const keys=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.stopPropagation();setOpen(false);}};
    document.addEventListener("pointerdown",away,true);document.addEventListener("keydown",keys,true);
    return()=>{document.removeEventListener("pointerdown",away,true);document.removeEventListener("keydown",keys,true);};
  },[open]);
  const words=query.trim().toLowerCase();
  const sections=useMemo(()=>words
    ? [{id:"search",label:"Search results",entries:CATEGORIES.flatMap(c=>c.entries).filter(([,name],i,all)=>name.includes(words)&&all.findIndex(([,n])=>n===name)===i)}]
    : CATEGORIES.filter(c=>c.id===category),[words,category]);
  return <div className="bu-reply-emoji" ref={holder}>
    <button type="button" className="bu-secondary bu-emoji-trigger" disabled={disabled} aria-expanded={open} aria-haspopup="dialog" title="Emoji"
      onMouseDown={event=>event.preventDefault()} onClick={()=>{setOpen(value=>!value);setQuery("");}}>
      <SmilePlus size={16} aria-hidden="true"/><span className="bu-tool-label">Emoji</span></button>
    {open&&<div className="bu-emoji-panel" data-aps-dark-skip="" role="dialog" aria-label={label}>
      <div className="bu-emoji-tabs" role="tablist" aria-label="Emoji categories">{CATEGORIES.map(c=>
        <button type="button" role="tab" key={c.id} aria-selected={!words&&category===c.id} title={c.label}
          onMouseDown={event=>event.preventDefault()} onClick={()=>{setCategory(c.id);setQuery("");}}>{c.entries[0][0]}</button>)}</div>
      <label className="bu-emoji-search"><Search size={14} aria-hidden="true"/>
        <input ref={search} type="text" role="searchbox" placeholder="Search" aria-label="Search emojis" value={query} maxLength={40}
          onChange={event=>setQuery(event.target.value)}/></label>
      <div className="bu-emoji-body">{sections.map(section=><section key={section.id} aria-label={section.label}>
        <h4>{section.label}</h4>
        {section.entries.length?<div className="bu-emoji-grid">{section.entries.map(([emoji,name])=>
          <button type="button" key={section.id+emoji+name} aria-label={name} disabled={disabled}
            onMouseEnter={()=>setHover([emoji,name])} onFocus={()=>setHover([emoji,name])}
            onMouseDown={event=>event.preventDefault()} onClick={()=>{choose(emoji);setOpen(false);}}>{emoji}</button>)}</div>
          :<p className="bu-emoji-none">No emojis match this search.</p>}
      </section>)}</div>
      <div className="bu-emoji-preview" aria-hidden="true">{hover?<><span>{hover[0]}</span>{hover[1].replace(/^./,c=>c.toUpperCase())}</>:null}</div>
    </div>}
  </div>;
}
