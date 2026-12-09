import { createElement as h, useEffect, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  FormField,
  Icon,
  LoadingState,
  PageHeader,
  SurfaceCard,
} from "./components.js";
import "./company-hub.css";

const EMPTY_TEMPLATE = { title: "", description: "" };
const EMPTY_STEP = {
  title: "",
  description: "",
  category: "Getting Started",
  resourceUrl: "",
  sortOrder: 10,
  required: true,
};

function textField(id, label, value, onChange, options = {}) {
  return h(
    FormField,
    { id, label, hint: options.hint },
    options.multiline
      ? h("textarea", {
          id,
          value: value ?? "",
          rows: options.rows || 3,
          required: Boolean(options.required),
          onChange: (event) => onChange(event.target.value),
        })
      : h("input", {
          id,
          type: options.type || "text",
          value: value ?? "",
          required: Boolean(options.required),
          min: options.min,
          onChange: (event) => onChange(options.type === "number" ? Number(event.target.value) : event.target.value),
        }),
  );
}

function dateLabel(value) {
  if (!value) return "No due date";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
  }).format(new Date(value + "T00:00:00"));
}

export function GuidedOnboarding({
  repository,
  people = [],
  actor = null,
  refreshKey = 0,
  onNotice = () => {},
}) {
  const [data, setData] = useState({ templates: [], steps: [], assignments: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [templateOpen, setTemplateOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState("");
  const [templateDraft, setTemplateDraft] = useState(EMPTY_TEMPLATE);
  const [stepTemplateId, setStepTemplateId] = useState("");
  const [editingStepId, setEditingStepId] = useState("");
  const [stepDraft, setStepDraft] = useState(EMPTY_STEP);
  const [employeeId, setEmployeeId] = useState(actor?.id || "");
  const [dueDate, setDueDate] = useState("");

  async function loadOnboarding() {
    setLoading(true);
    setError("");
    try {
      const result = await repository.loadOnboarding();
      setData(result);
      return result;
    } catch (requestError) {
      setError(requestError?.message || "Onboarding data could not be loaded.");
      return null;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const result = await repository.loadOnboarding();
        if (!cancelled) setData(result);
      } catch (requestError) {
        if (!cancelled) setError(requestError?.message || "Onboarding data could not be loaded.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [repository, refreshKey]);

  async function submitCommand(action, record, successMessage) {
    setBusy(true);
    setError("");
    try {
      await repository.submitOnboarding(action, record);
      await loadOnboarding();
      onNotice(successMessage);
      return true;
    } catch (requestError) {
      setError(requestError?.message || "Onboarding change could not be saved.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startTemplateCreate() {
    setEditingTemplateId("");
    setTemplateDraft(EMPTY_TEMPLATE);
    setTemplateOpen(true);
  }

  function startTemplateEdit(template) {
    setEditingTemplateId(template.id);
    setTemplateDraft({ title: template.title, description: template.description });
    setTemplateOpen(true);
  }

  async function saveTemplate(event) {
    event.preventDefault();
    const action = editingTemplateId ? "template-update" : "template-create";
    const record = editingTemplateId
      ? { templateId: editingTemplateId, ...templateDraft }
      : templateDraft;
    const saved = await submitCommand(action, record, editingTemplateId ? "Onboarding template updated." : "Onboarding template created.");
    if (!saved) return;
    setTemplateOpen(false);
    setEditingTemplateId("");
    setTemplateDraft(EMPTY_TEMPLATE);
  }

  function startStepCreate(templateId) {
    setStepTemplateId(templateId);
    setEditingStepId("");
    setStepDraft(EMPTY_STEP);
  }

  function startStepEdit(step) {
    setStepTemplateId(step.templateId);
    setEditingStepId(step.id);
    setStepDraft({
      title: step.title,
      description: step.description,
      category: step.category,
      resourceUrl: step.resourceUrl || "",
      sortOrder: step.sortOrder,
      required: step.required,
    });
  }

  async function saveStep(event) {
    event.preventDefault();
    const action = editingStepId ? "step-update" : "step-create";
    const record = editingStepId
      ? { stepId: editingStepId, ...stepDraft }
      : { templateId: stepTemplateId, ...stepDraft };
    const saved = await submitCommand(action, record, editingStepId ? "Onboarding step updated." : "Onboarding step added.");
    if (!saved) return;
    setStepTemplateId("");
    setEditingStepId("");
    setStepDraft(EMPTY_STEP);
  }

  async function assignTemplate(templateId) {
    if (!employeeId) {
      setError("Select an employee before assigning the onboarding template.");
      return;
    }
    await submitCommand("assign", {
      templateId,
      employeeId,
      dueDate,
    }, "Onboarding assigned.");
  }

  async function toggleStep(assignment, step, completed) {
    await submitCommand(
      completed ? "complete" : "reopen-step",
      { assignmentId: assignment.id, stepId: step.id },
      completed ? "Onboarding step completed." : "Onboarding step reopened.",
    );
  }

  const sortedPeople = [...people].sort((left, right) =>
    String(left.name || "").localeCompare(String(right.name || "")),
  );
  const activeTemplates = data.templates.filter((template) => template.active);
  const completedAssignments = data.assignments.filter((assignment) => assignment.status === "completed").length;
  const activeAssignments = data.assignments.filter((assignment) => assignment.status === "active").length;

  return h(
    "div",
    { className: "ic-hub-page" },
    h(PageHeader, {
      eyebrow: "INTRACOM / PEOPLE",
      title: "Guided Onboarding",
      description: "Build reusable onboarding checklists, assign them to employees and track completion against real workspace records.",
      actions: h(
        Button,
        { variant: "primary", onClick: startTemplateCreate, disabled: busy },
        h(Icon, { name: "plus", size: 16 }),
        "New template",
      ),
    }),
    h(
      "div",
      { className: "ic-hub-stats" },
      h("div", { className: "ic-hub-stat" },
        h("span", null, "Active templates"),
        h("strong", null, String(activeTemplates.length)),
      ),
      h("div", { className: "ic-hub-stat" },
        h("span", null, "In progress"),
        h("strong", null, String(activeAssignments)),
      ),
      h("div", { className: "ic-hub-stat" },
        h("span", null, "Completed"),
        h("strong", null, String(completedAssignments)),
      ),
    ),
    templateOpen
      ? h(
          SurfaceCard,
          {
            title: editingTemplateId ? "Edit onboarding template" : "Create onboarding template",
            description: "Templates define the reusable steps employees follow.",
            actions: h(Button, { variant: "ghost", onClick: () => setTemplateOpen(false), disabled: busy }, "Cancel"),
          },
          h(
            "form",
            { className: "ic-hub-form", onSubmit: saveTemplate },
            textField("ic-onboarding-template-title", "Template title", templateDraft.title,
              (value) => setTemplateDraft((current) => ({ ...current, title: value })), { required: true }),
            textField("ic-onboarding-template-description", "Description", templateDraft.description,
              (value) => setTemplateDraft((current) => ({ ...current, description: value })), { multiline: true }),
            h("div", { className: "ic-hub-actions" },
              h(Button, { type: "submit", variant: "primary", disabled: busy },
                h(Icon, { name: "check", size: 15 }),
                busy ? "Saving…" : editingTemplateId ? "Save template" : "Create template",
              ),
            ),
          ),
        )
      : null,
    error ? h("p", { className: "ic-hub-error", role: "alert" }, error) : null,
    loading
      ? h(LoadingState, { label: "Loading onboarding templates and progress…" })
      : h(
          "div",
          { className: "ic-hub-layout" },
          h(
            SurfaceCard,
            {
              title: "Onboarding templates",
              description: "Create and maintain reusable checklists. A template needs at least one step before it can be assigned.",
            },
            data.templates.length
              ? h(
                  "div",
                  { className: "ic-hub-list" },
                  data.templates.map((template) => {
                    const steps = data.steps.filter((step) => step.templateId === template.id);
                    return h(
                      "article",
                      { key: template.id, className: "ic-hub-item" },
                      h(
                        "div",
                        { className: "ic-hub-item__top" },
                        h("div", { className: "ic-hub-item__labels" },
                          h(Badge, { tone: template.active ? "success" : "neutral" }, template.active ? "Active" : "Archived"),
                          h("span", { className: "ic-hub-muted" }, steps.length + " steps"),
                        ),
                        h("span", { className: "ic-hub-muted" }, "v" + template.version),
                      ),
                      h("h3", { className: "ic-hub-item__title" }, template.title),
                      template.description ? h("p", { className: "ic-hub-item__body" }, template.description) : null,
                      steps.length
                        ? h(
                            "ol",
                            { className: "ic-hub-step-list" },
                            steps.map((step) =>
                              h(
                                "li",
                                { key: step.id, className: "ic-hub-step" },
                                h("div", { className: "ic-hub-step__copy" },
                                  h("strong", null, step.title),
                                  h("span", null, step.category + (step.required ? " · Required" : " · Optional")),
                                  step.description ? h("p", null, step.description) : null,
                                  step.resourceUrl ? h("a", { href: step.resourceUrl, target: "_blank", rel: "noopener noreferrer" }, "Open resource") : null,
                                ),
                                h("div", { className: "ic-hub-actions" },
                                  h(Button, { size: "small", variant: "ghost", onClick: () => startStepEdit(step), disabled: busy },
                                    h(Icon, { name: "pencil", size: 13 }), "Edit",
                                  ),
                                  h(Button, { size: "small", variant: "ghost", onClick: () => submitCommand("step-archive", { stepId: step.id }, "Onboarding step archived."), disabled: busy }, "Archive"),
                                ),
                              ),
                            ),
                          )
                        : h("p", { className: "ic-hub-muted" }, "No steps added yet."),
                      h(
                        "div",
                        { className: "ic-hub-actions ic-hub-actions--wrap" },
                        h(Button, { size: "small", variant: "secondary", onClick: () => startTemplateEdit(template), disabled: busy },
                          h(Icon, { name: "pencil", size: 14 }), "Edit template",
                        ),
                        template.active
                          ? h(Button, { size: "small", variant: "secondary", onClick: () => startStepCreate(template.id), disabled: busy },
                              h(Icon, { name: "plus", size: 14 }), "Add step",
                            )
                          : null,
                        template.active
                          ? h(Button, { size: "small", variant: "ghost", onClick: () => submitCommand("template-archive", { templateId: template.id }, "Onboarding template archived."), disabled: busy }, "Archive")
                          : h(Button, { size: "small", variant: "secondary", onClick: () => submitCommand("template-update", { templateId: template.id, active: true }, "Onboarding template restored."), disabled: busy }, "Restore"),
                      ),
                      stepTemplateId === template.id
                        ? h(
                            "form",
                            { className: "ic-hub-form ic-hub-form--nested", onSubmit: saveStep },
                            h("h4", null, editingStepId ? "Edit step" : "Add onboarding step"),
                            textField("ic-onboarding-step-title", "Step title", stepDraft.title,
                              (value) => setStepDraft((current) => ({ ...current, title: value })), { required: true }),
                            textField("ic-onboarding-step-description", "Instructions", stepDraft.description,
                              (value) => setStepDraft((current) => ({ ...current, description: value })), { multiline: true }),
                            h("div", { className: "ic-hub-form-grid" },
                              textField("ic-onboarding-step-category", "Category", stepDraft.category,
                                (value) => setStepDraft((current) => ({ ...current, category: value }))),
                              textField("ic-onboarding-step-order", "Order", String(stepDraft.sortOrder),
                                (value) => setStepDraft((current) => ({ ...current, sortOrder: value })), { type: "number", min: 0 }),
                            ),
                            textField("ic-onboarding-step-resource", "Resource URL (optional)", stepDraft.resourceUrl,
                              (value) => setStepDraft((current) => ({ ...current, resourceUrl: value })), { hint: "Use a full https:// or http:// URL." }),
                            h("label", { className: "ic-hub-checkbox" },
                              h("input", { type: "checkbox", checked: stepDraft.required,
                                onChange: (event) => setStepDraft((current) => ({ ...current, required: event.target.checked })) }),
                              h("span", null, "Required step"),
                            ),
                            h("div", { className: "ic-hub-actions" },
                              h(Button, { type: "submit", variant: "primary", disabled: busy }, editingStepId ? "Save step" : "Add step"),
                              h(Button, { variant: "ghost", onClick: () => { setStepTemplateId(""); setEditingStepId(""); }, disabled: busy }, "Cancel"),
                            ),
                          )
                        : null,
                      template.active && steps.length
                        ? h(
                            "div",
                            { className: "ic-hub-assign" },
                            h("strong", null, "Assign to an employee"),
                            h(
                              "div",
                              { className: "ic-hub-form-grid" },
                              h(
                                FormField,
                                { id: "ic-onboarding-employee-" + template.id, label: "Employee" },
                                h(
                                  "select",
                                  {
                                    id: "ic-onboarding-employee-" + template.id,
                                    value: employeeId,
                                    onChange: (event) => setEmployeeId(event.target.value),
                                  },
                                  h("option", { value: "" }, "Select employee"),
                                  sortedPeople.map((person) => h("option", { key: person.id, value: person.id }, [person.name, person.company, person.departmentId].filter(Boolean).join(" · "))),
                                ),
                              ),
                              h(
                                FormField,
                                { id: "ic-onboarding-due-" + template.id, label: "Due date" },
                                h("input", {
                                  id: "ic-onboarding-due-" + template.id,
                                  type: "date",
                                  value: dueDate,
                                  onChange: (event) => setDueDate(event.target.value),
                                }),
                              ),
                            ),
                            h(Button, { size: "small", variant: "primary", onClick: () => assignTemplate(template.id), disabled: busy || !employeeId },
                              h(Icon, { name: "users", size: 14 }), "Assign template",
                            ),
                          )
                        : null,
                    );
                  }),
                )
              : h(EmptyState, {
                  title: "No onboarding templates",
                  description: "Create a checklist, add its steps and assign it to an employee.",
                  action: h(Button, { variant: "secondary", onClick: startTemplateCreate }, "Create first template"),
                }),
          ),
          h(
            SurfaceCard,
            {
              title: "Employee progress",
              description: "Assignments, due dates and completion state are saved in the native INTRACOM database.",
            },
            data.assignments.length
              ? h(
                  "div",
                  { className: "ic-hub-list" },
                  data.assignments.map((assignment) => {
                    const template = data.templates.find((item) => item.id === assignment.templateId);
                    const steps = data.steps.filter((step) => step.templateId === assignment.templateId);
                    const progress = new Map((assignment.progress || []).map((item) => [item.stepId, item]));
                    const requiredSteps = steps.filter((step) => step.required);
                    const completedRequired = requiredSteps.filter((step) => progress.get(step.id)?.completedAt).length;
                    const percent = requiredSteps.length ? Math.round((completedRequired / requiredSteps.length) * 100) : 0;
                    return h(
                      "article",
                      { key: assignment.id, className: "ic-hub-item" },
                      h(
                        "div",
                        { className: "ic-hub-item__top" },
                        h("div", { className: "ic-hub-item__labels" },
                          h(Badge, { tone: assignment.status === "completed" ? "success" : assignment.status === "cancelled" ? "neutral" : "info" }, assignment.status),
                        ),
                        h("span", { className: "ic-hub-muted" }, dateLabel(assignment.dueDate)),
                      ),
                      h("h3", { className: "ic-hub-item__title" }, assignment.employeeName),
                      h("p", { className: "ic-hub-muted" }, (template?.title || "Onboarding template") + " · Assigned by " + assignment.assignedByName),
                      h("div", { className: "ic-hub-progress" },
                        h("div", { className: "ic-hub-progress__label" },
                          h("span", null, completedRequired + " of " + requiredSteps.length + " required steps"),
                          h("strong", null, percent + "%"),
                        ),
                        h("div", { className: "ic-hub-progress__track" },
                          h("span", { style: { width: percent + "%" } }),
                        ),
                      ),
                      steps.length
                        ? h(
                            "ul",
                            { className: "ic-hub-checklist" },
                            steps.map((step) => {
                              const complete = Boolean(progress.get(step.id)?.completedAt);
                              return h(
                                "li",
                                { key: step.id },
                                h("label", { className: "ic-hub-checklist__item" },
                                  h("input", {
                                    type: "checkbox",
                                    checked: complete,
                                    disabled: busy || assignment.status === "cancelled",
                                    onChange: (event) => toggleStep(assignment, step, event.target.checked),
                                  }),
                                  h("span", null, step.title),
                                  !step.required ? h(Badge, { tone: "neutral" }, "Optional") : null,
                                ),
                              );
                            }),
                          )
                        : h("p", { className: "ic-hub-muted" }, "No active steps remain in this template."),
                      assignment.status !== "cancelled"
                        ? h("div", { className: "ic-hub-actions" },
                            h(Button, { size: "small", variant: "ghost", onClick: () => submitCommand("cancel-assignment", { assignmentId: assignment.id }, "Onboarding assignment cancelled."), disabled: busy }, "Cancel assignment"),
                          )
                        : null,
                    );
                  }),
                )
              : h(EmptyState, {
                  title: "No employee assignments",
                  description: "Create an onboarding template and assign it to an employee to begin tracking progress.",
                }),
          ),
        ),
  );
}
