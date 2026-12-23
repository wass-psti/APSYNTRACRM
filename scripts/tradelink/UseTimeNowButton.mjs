import React from 'react';

// React owns the fixed presentation. The portal supplies its existing escaped
// action attributes, preserving native event delegation and eligibility.
export function UseTimeNowButton(){
 return React.createElement('button',{
  type:'button',
  'data-tl-use-time-now':'',
  'data-tl-use-time-props':''
 },'Use Time Now');
}
