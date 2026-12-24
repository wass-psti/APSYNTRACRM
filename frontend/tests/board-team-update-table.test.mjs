import test from 'node:test';
import assert from 'node:assert/strict';
import {getSchema} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {TableMap,addRowAfter,addColumnAfter,deleteColumn,deleteRow,tableEditing} from '@tiptap/pm/tables';
import {EditorState,TextSelection} from '@tiptap/pm/state';
import {boardUpdateTableExtensions} from '../board/collaboration/ui/BoardUpdateTable.ts';
import {normalizeBoardUpdateDocument} from '../board/collaboration/ui/board-update-document.ts';

test('native ProseMirror table schema, editing commands and canonical readback retain rectangular cells',()=>{
 const schema=getSchema([StarterKit.configure({document:false}),...boardUpdateTableExtensions]);
 assert.equal(schema.nodes.table.spec.tableRole,'table');
 assert.equal(schema.nodes.tableHeader.spec.tableRole,'header_cell');
 const t={type:'table',content:[
  {type:'tableRow',content:[{type:'tableHeader',content:[{type:'paragraph',content:[{type:'text',text:'Typed'}]}]},{type:'tableHeader',content:[{type:'paragraph'}]}]},
  {type:'tableRow',content:[{type:'tableCell',content:[{type:'paragraph'}]},{type:'tableCell',content:[{type:'paragraph'}]}]}
 ]};
 const draft={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Retain draft'}]},t]};
 const doc=schema.nodeFromJSON(draft);doc.check();
 // Place the cursor inside the first cell using the actual schema position.
 let cellPosition;
 doc.descendants((node,pos)=>{if(node.type.name==='tableHeader'&&cellPosition===undefined)cellPosition=pos+2;});
 let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,cellPosition),plugins:[tableEditing()]});
 const dispatch=tr=>{state=state.apply(tr);};
 const dimensions=()=>{const map=TableMap.get(state.doc.child(1));return [map.width,map.height];};
 assert.deepEqual(dimensions(),[2,2]);
 assert(addRowAfter(state,dispatch)); assert.deepEqual(dimensions(),[2,3]);
 assert(addColumnAfter(state,dispatch)); assert.deepEqual(dimensions(),[3,3]);
 assert(deleteColumn(state,dispatch)); assert.deepEqual(dimensions(),[2,3]);
 assert(deleteRow(state,dispatch)); assert.deepEqual(dimensions(),[2,2]);
 state.doc.check();
 const normalized=normalizeBoardUpdateDocument(state.doc.toJSON());
 assert.match(normalized.plainText,/^Retain draft/);
 assert.deepEqual(normalizeBoardUpdateDocument(normalized.document),normalized);
 assert.throws(()=>schema.nodeFromJSON({type:'doc',content:[{type:'blockquote',content:[t]}]}).check());
});
