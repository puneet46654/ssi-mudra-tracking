"use client";

import { Check, Copy, KeyRound, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { DEPARTMENTS, STEPS } from "@backend/lib/steps";
import { Avatar, Badge, Button, Card, Chip, Dialog, DialogActions, Empty, Field, Filters, FormError, Input, Loading, PageHead, Row, SearchBox, Segmented, Select, Table, useSort, useSubmit } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { initials } from "@/lib/format";
import { useKept } from "@/lib/keep";
import { useMe } from "@/lib/me";
import type { Department, Profile, Role } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLES: { value: Role; label: string }[] = [{ value: "employee", label: "Step employee" }, { value: "manager", label: "Manager" }, { value: "admin", label: "Administrator" }];
type Secret = { name: string; username: string; password: string };

export default function EmployeesPage() {
  const { data, error } = useApi<{ employees: Profile[] }>("/api/employees");
  const [search, setSearch] = useKept("employees-search", "");
  const [form, setForm] = useState<Profile | "new" | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);
  const { sorted, column } = useSort<Profile>("employees", { name: (e) => e.name, department: (e) => e.department, step: (e) => e.steps[0] ?? 99, status: (e) => (e.isActive ? 0 : 1) }, "step");
  if (!data) return <><PageHead title="Employees" /><Loading error={error} /></>;
  const wanted = search.trim().toLowerCase();
  const list = sorted(data.employees.filter((e) => `${e.name} ${e.username} ${e.department}`.toLowerCase().includes(wanted)));
  const without = STEPS.filter((s) => !data.employees.some((e) => e.isActive && e.steps.includes(s.no)));

  return (
    <>
      <PageHead title="Employees">
        <Button look="primary" icon={UserPlus} onClick={() => setForm("new")}>Add Employee</Button>
      </PageHead>
      {without.length > 0 && <p className="mb-4 rounded-xl bg-warning-bg px-4.5 py-3 text-sm text-warning">No active employee for {without.length > 1 ? "steps" : "step"} {without.map((s) => s.no).join(", ")}. Instruments cannot pass there.</p>}
        <Card>
          <Filters>
            <SearchBox aria-label="Search employees" placeholder="Name, login ID or department" value={search} onChange={(event) => setSearch(event.target.value)} className="w-72" />
            <p className="ml-auto text-sm text-grey">{data.employees.filter((e) => e.isActive).length} active. Click someone to change them.</p>
          </Filters>
          {list.length ? (
            <Table head={[column("Employee", "name"), column("Department", "department"), column("Steps", "step"), column("Status", "status"), ""]}>
              {list.map((e) => (
                <Row key={e.username} onOpen={() => setForm(e)}>
                  <td><span className="flex items-center gap-3"><Avatar>{initials(e.name)}</Avatar><span><button type="button" aria-label={`Change ${e.name}`} onClick={() => setForm(e)} className="block font-medium hover:underline">{e.name}</button><span className="block text-sm text-grey">@{e.username}</span></span></span></td>
                  <td className="text-ink2">{e.department}</td>
                  <td>{e.role !== "employee" ? <span className="text-ink2">{e.role === "admin" ? "Administrator" : "Manager"}</span> : e.steps.length ? <span className="flex max-w-70 flex-wrap gap-1.5">{e.steps.map((no) => <Chip key={no}>{no}</Chip>)}</span> : <span className="text-sm text-grey">None yet</span>}</td>
                  <td className="state"><Badge tone={e.isActive ? "green" : "grey"}>{e.isActive ? "Active" : "Inactive"}</Badge></td>
                </Row>
              ))}
            </Table>
          ) : <Empty icon={Users} title="No employee matches" />}
        </Card>
      {form && <EmployeeForm key={form === "new" ? "new" : form.username} employee={form === "new" ? undefined : form} onClose={() => setForm(null)} onSecret={setSecret} />}
      {secret && <SecretDialog secret={secret} onClose={() => setSecret(null)} />}
    </>
  );
}

const suggest = (name: string) => name.trim().toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter(Boolean).join(".");

function EmployeeForm({ employee, onClose, onSecret }: { employee?: Profile; onClose: () => void; onSecret: (secret: Secret) => void }) {
  const me = useMe();
  const [name, setName] = useState(employee?.name ?? "");
  const [login, setLogin] = useState<string | null>(employee?.username ?? null);
  const [role, setRole] = useState<Role>(employee?.role ?? "employee");
  const [department, setDepartment] = useState<Department>(employee?.department ?? "Production");
  const [steps, setSteps] = useState<number[]>(employee?.steps ?? []);
  const [active, setActive] = useState(employee?.isActive ?? true);
  const username = login ?? suggest(name);
  const self = employee?.username === me?.username;
  const { onSubmit, busy, error } = useSubmit(async () => {
    const body = { name, username, role, department, steps };
    if (employee) {
      await send("PATCH", `/api/employees/${employee.username}`, { ...body, isActive: active });
      say(`${name} saved.`);
    } else {
      const made = await send<{ employee: Profile; password: string }>("POST", "/api/employees", body);
      onSecret({ name: made.employee.name, username: made.employee.username, password: made.password });
    }
    onClose();
  });
  return (
    <Dialog title={employee ? "Change Employee" : "Add Employee"} onClose={onClose}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="Full name"><Input autoFocus={!employee} required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="For example Lata Verma" /></Field>
        <Field label="Login ID" note={employee ? "The login ID stays the same" : undefined}><Input required disabled={!!employee} maxLength={40} autoCapitalize="none" spellCheck={false} value={username} onChange={(event) => setLogin(event.target.value.toLowerCase())} placeholder="lata.verma" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Role"><Select value={role} disabled={self} onChange={(event) => setRole(event.target.value as Role)}>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select></Field>
          <Field label="Department"><Select value={department} onChange={(event) => setDepartment(event.target.value as Department)}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</Select></Field>
        </div>
        {role === "employee" ? (
          <div role="group" aria-label="Steps this employee can work on">
            <p className="mb-2 text-sm font-medium">Steps this employee can work on</p>
            <div className="grid grid-cols-8 gap-1.5">
              {STEPS.map((s) => {
                const on = steps.includes(s.no);
                return <button key={s.no} type="button" title={s.name} aria-label={`Step ${s.no}, ${s.name}`} aria-pressed={on} onClick={() => setSteps(on ? steps.filter((no) => no !== s.no) : [...steps, s.no].sort((a, b) => a - b))} className={cn("grid h-9 place-items-center rounded-lg border text-sm font-medium tabular-nums transition", on ? "border-primary bg-primary text-white" : "border-line hover:bg-subtle")}>{s.no}</button>;
              })}
            </div>
            <p className="mt-2 text-sm text-grey">{steps.length ? steps.map((no) => STEPS[no - 1].name).join(", ") : "None selected"}</p>
          </div>
        ) : <p className="text-sm text-grey">{role === "manager" ? "Sees all pages, but cannot change anything." : "Can change everything: orders, codes, employees, lists and defects."}</p>}
        {employee && !self && <div className="flex items-center justify-between"><span className="text-sm font-medium">Status</span><Segmented label="Status" value={active ? 1 : 0} onChange={(v) => setActive(v === 1)} options={[{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }]} /></div>}
        <div>
          <FormError>{error}</FormError>
          <DialogActions><Button onClick={onClose}>Cancel</Button><Button type="submit" look="primary" icon={Check} busy={busy}>Save Employee</Button></DialogActions>
          {employee && !self && <Button icon={KeyRound} className="mt-3 w-full" onClick={async () => {
            const { password } = await send<{ password: string }>("POST", `/api/employees/${employee.username}/password`);
            onSecret({ name: employee.name, username: employee.username, password });
          }}>Reset Password</Button>}
        </div>
      </form>
    </Dialog>
  );
}

function SecretDialog({ secret, onClose }: { secret: Secret; onClose: () => void }) {
  return (
    <Dialog title="Give this password" note={`For ${secret.name}. It is shown only now.`} onClose={onClose}>
      <dl className="grid gap-3 rounded-2xl bg-subtle p-5">
        <div><dt className="text-sm text-grey">Login ID</dt><dd className="font-mono text-lg font-medium">{secret.username}</dd></div>
        <div><dt className="text-sm text-grey">Password</dt><dd className="font-mono text-xl font-medium">{secret.password}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-grey">If it is lost, use Reset Password to make a new one. An old password stops working at once.</p>
      <DialogActions>
        <Button icon={Copy} onClick={async () => { await navigator.clipboard.writeText(`Login ID: ${secret.username}\nPassword: ${secret.password}`); say("Copied."); }}>Copy</Button>
        <Button look="primary" onClick={onClose}>Done</Button>
      </DialogActions>
    </Dialog>
  );
}
