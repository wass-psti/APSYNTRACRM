import { useEffect, useMemo, useState } from "react";
import { BookOpen, Search, ArrowUpRight, FileText } from "lucide-react";
import { Button } from "../../../react/ui/Button";
import { Input, NativeSelect } from "../../../react/ui/Input";
import { searchManual, type ManualApplication, type ManualArticle } from "./manual-catalog";

type Props = {
  applications: ManualApplication[];
  currentApplicationId: string;
  onReady?: () => void;
};

function Article({ article }: { article: ManualArticle }) {
  const [step, setStep] = useState(0);
  const [guided, setGuided] = useState(false);
  return <article className="aps-manual-article">
    <p className="aps-manual-kicker">{article.module} · {article.navigationOnly ? "Navigation guide" : "Source-reviewed guidance"}</p>
    <h3>{article.title}</h3>
    <p>{article.summary}</p>
    <h4>Prerequisites</h4><p>{article.prerequisites}</p>
    <div className="aps-manual-step-heading">
      <h4>Instructions</h4>
      <Button type="button" size="sm" variant="outline" onClick={() => {setGuided(!guided); setStep(0);}}>
        {guided ? "Show all steps" : "Guided steps"}
      </Button>
    </div>
    {guided ? <div className="aps-manual-guided">
      <p role="status">Step {step + 1} of {article.steps.length}</p>
      <p>{article.steps[step]}</p>
      <div className="tw:flex tw:flex-wrap tw:gap-2">
        <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous</Button>
        <Button type="button" disabled={step === article.steps.length - 1} onClick={() => setStep(step + 1)}>Next</Button>
      </div>
    </div> : <ol>{article.steps.map((text, index) => <li key={index}>{text}</li>)}</ol>}
    <h4>Expected outcome</h4><p>{article.outcome}</p>
    <h4>Troubleshooting</h4><p>{article.troubleshooting}</p>
    {article.href && <Button asChild variant="outline"><a href={article.href}>Open existing manual <ArrowUpRight size={16} aria-hidden="true" /></a></Button>}
    <p className="aps-manual-evidence">{article.navigationOnly ? "Navigation only; detailed workflow coverage pending." : "Source reviewed; full workflow acceptance pending."}</p>
  </article>;
}

export function UserManual({ applications, currentApplicationId, onReady }: Props) {
  const [scope, setScope] = useState(applications.some(app => app.id === currentApplicationId) ? currentApplicationId : "all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const results = useMemo(() => searchManual(applications, query, scope), [applications, query, scope]);
  const current = results.find(article => article.id === selected) ?? results[0];
  const activeApplication = applications.find(app => app.id === scope);
  const matchingApplications = applications.filter(app => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return (scope === "all" || scope === app.id) &&
      terms.every(term => app.label.toLowerCase().includes(term));
  });
  useEffect(() => { onReady?.(); }, [onReady]);
  return <div className="aps-manual-content" data-user-manual-ready="true">
    <p className="aps-manual-intro"><BookOpen size={18} aria-hidden="true" /> Search guidance for your current workspace. Existing application manuals are retained.</p>
    <div className="aps-manual-filters">
      <div className="aps-manual-filter">
        <label htmlFor="aps-manual-search-input">Search documentation</label>
        <span className="aps-manual-search"><Search size={17} aria-hidden="true" /><Input id="aps-manual-search-input" type="search" value={query} onChange={event => {setQuery(event.target.value);setSelected("");}} placeholder="Search topics or workflows" /></span>
      </div>
      <div className="aps-manual-filter">
        <label htmlFor="aps-manual-application-filter">Application</label>
        <NativeSelect id="aps-manual-application-filter" aria-label="Application" data-aps-select-native="" value={scope} onChange={event => {setScope(event.target.value);setSelected("");}}>
          <option value="all">All available applications</option>
          <option value="platform">Platform basics</option>
          {applications.map(app => <option key={app.id} value={app.id}>{app.label}</option>)}
        </NativeSelect>
      </div>
    </div>
    <div className="aps-manual-layout">
      <nav aria-label="Manual topics" className="aps-manual-topics">
        <h3>Topics</h3><p role="status">{results.length} matching {results.length === 1 ? "topic" : "topics"}</p>
        {results.map(article => <button key={article.id} type="button" aria-current={article.id === current?.id ? "true" : undefined} onClick={() => setSelected(article.id)}><FileText size={16} aria-hidden="true" />{article.title}</button>)}
        <h3>Application directory</h3>
        {matchingApplications.map(app => <button type="button" key={app.id} onClick={() => {setScope(app.id);setSelected("");setQuery("");}}>{app.label}</button>)}
      </nav>
      <section className="aps-manual-detail" aria-label="Selected guidance">
        {activeApplication && <div className="aps-manual-app-header"><h3>{activeApplication.label}</h3><Button asChild variant="outline" size="sm"><a href={activeApplication.href}>Open application <ArrowUpRight size={15} aria-hidden="true" /></a></Button></div>}
        {current ? <Article key={current.id} article={current} /> : <div className="aps-manual-empty"><h3>{query ? "No matching topics" : "Detailed guidance pending"}</h3><p>{query ? "Try another search term or select another application." : "This application is listed in the current workspace. Its detailed manual has not yet been validated and published."}</p></div>}
      </section>
    </div>
  </div>;
}
