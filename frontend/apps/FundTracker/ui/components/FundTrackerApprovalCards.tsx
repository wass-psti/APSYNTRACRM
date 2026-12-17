import {Button} from '../../../../react/ui/Button.tsx';
import {AppIcon} from '../../../../react/ui/AppIcon.tsx';
type Props={requestId:string;financeEligible:boolean;gmEligible:boolean;bankEligible:boolean;bankInfo:string;gmApprovalRequired?:boolean;financeReleaseNote?:string};
export function FundTrackerApprovalCards({requestId,financeEligible,gmEligible,bankEligible,bankInfo,gmApprovalRequired=true,financeReleaseNote='GM approval is not required for this request.'}:Props){
 return <div data-frt-react-approval className="tw:flex tw:flex-col tw:gap-3">
 {financeEligible&&<section className="frt-reference-card tw:rounded-lg tw:border tw:p-4" data-frt-approval-card>
 <h3 className="tw:flex tw:items-center tw:gap-2"><AppIcon name="circle-check" size={18}/>Finance Approval Required</h3>
 <p>{gmApprovalRequired?'Review and endorse this fund request to GM.':'Review and authorize this fund request for release.'}</p>
 <label htmlFor="frt-finance-remarks">Approval Notes</label>
 <textarea id="frt-finance-remarks" data-frt-approval-remarks="" maxLength={500} className="tw:w-full tw:rounded-md tw:border tw:p-2"/>
 <Button type="button" className="primary frt-reference-primary tw:w-full" data-action="frt-finance-action" data-request-id={requestId} data-frt-action="approve"><AppIcon name="circle-check" size={16}/>{gmApprovalRequired?'Approve & Endorse to GM':'Approve Fund Request'}</Button>
 </section>}
 <section className="frt-reference-card frt-reference-transfer tw:rounded-lg tw:border tw:p-4" data-frt-gm-card>
 <h3 className="tw:flex tw:items-center tw:gap-2"><AppIcon name="send" size={18}/>Fund Release & Transfer</h3>
 {gmApprovalRequired?<><label htmlFor="frt-gm-remarks">GM Approval Notes</label>
 <textarea id="frt-gm-remarks" data-frt-approval-remarks="" maxLength={500} disabled={!gmEligible} className="tw:w-full tw:rounded-md tw:border tw:p-2"/>
 <Button type="button" className="primary frt-reference-primary tw:w-full" disabled={!gmEligible} data-action="frt-finance-action" data-request-id={requestId} data-frt-action="transfer"><AppIcon name="send" size={16}/>Approve for Release</Button></>:<p className="frt-lifecycle-note" data-frt-finance-release-note>{financeReleaseNote}</p>}
 <p className="frt-lifecycle-note">{gmApprovalRequired?"GM verification is not proof of bank transfer.":"Finance authorization is not proof of bank transfer."} The liquidation deadline is calculated only from separately recorded bank-execution evidence.</p>
 </section>
 <section className="frt-reference-card tw:rounded-lg tw:border tw:p-4">
 <h3 className="tw:flex tw:items-center tw:gap-2"><AppIcon name="receipt" size={18}/>Bank execution information</h3>
 <p className="frt-lifecycle-note">{bankInfo}</p>
 {bankEligible&&<><label htmlFor="frt-transfer-details">Transfer Confirmation Details</label><textarea id="frt-transfer-details" rows={5} placeholder="Actual execution timestamp (ISO 8601 with timezone), then transfer details" className="tw:w-full tw:rounded-md tw:border tw:p-2"/><Button type="button" className="primary frt-reference-primary tw:w-full" data-action="frt-bank-record" data-request-id={requestId}><AppIcon name="receipt" size={16}/>Confirm Fund Transfer</Button></>}
 </section></div>;
}
