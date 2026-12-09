"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  ClipboardList,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchFullTasks, type FullTaskRow } from "@/app/lib/queries/tasks";
import { resolveTask } from "@/app/lib/mutations/tasks";
import { useAuth } from "@/app/lib/auth-context";
import { canEdit } from "@/app/lib/permissions";
import { GeoFilters } from "@/app/components/geo/GeoFilters";
import { fetchTaskAssignees } from "@/app/lib/queries/assignments";
import {
  DEFAULT_TASK_FILTER, deriveTaskFilterOptions, filterTasks, filterTasksForSummary, hasActiveFilters, hoyCaracas, taskTitleLabel, taskTypeLabel,
} from "@/app/lib/queries/taskFilters";
import { describeTaskFilter, summarizeTasks } from "@/app/lib/queries/taskSummary";
import { useTaskFilterUrl } from "@/app/lib/hooks/useTaskFilterUrl";
import { TaskFilters } from "@/app/components/tareas/TaskFilters";
import { TaskSummaryPanel } from "@/app/components/tareas/TaskSummary";
import { TaskVisitDetail } from "@/app/components/tareas/TaskVisitDetail";
import { TaskResolutionNote } from "@/app/components/tareas/TaskResolutionNote";
import Segmented from "@/app/components/ui/Segmented";
import { parseTareasTab, serializeTaskParams, type TareasTab } from "@/app/lib/queries/taskUrl";
import type { TaskFilterValue } from "@/app/lib/queries/taskFilters";
import { SkeletonTaskList, TareasSkeleton } from "@/app/components/ui/Skeleton";

type TaskStatus = "open" | "resolved";

const STATUS_BADGE: Record<TaskStatus, string> = {
  open:     "badge badge-danger",
  resolved: "badge badge-success",
};

const STATUS_LABEL: Record<TaskStatus, string> = {
  open:     "Abierta",
  resolved: "Completada",
};

const STATUS_FILTERS: { key: TaskStatus | "all"; label: string }[] = [
  { key: "all",      label: "Todas"       },
  { key: "open",     label: "Abiertas"    },
  { key: "resolved", label: "Completadas" },
];

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `Hace ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs}h`;
  return `Hace ${Math.floor(hrs / 24)}d`;
}

function TareasPageInner() {
  const { data: rawTasks, loading, error, refetch } = useSupabaseQuery(fetchFullTasks, [], "tasks:full");
  const tasks = useMemo(() => rawTasks ?? [], [rawTasks]);
  const { data: rawAssignees, loading: assigneesLoading, error: assigneesError } = useSupabaseQuery(fetchTaskAssignees, [], "assignees");
  const assignees = useMemo(() => rawAssignees ?? [], [rawAssignees]);
  const vendedorDisabled = assigneesLoading || !!assigneesError;
  const [filter, setFilter] = useTaskFilterUrl();
  const today = useMemo(() => hoyCaracas(), []);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const options  = useMemo(() => deriveTaskFilterOptions(tasks, assignees), [tasks, assignees]);
  const filtered = useMemo(() => filterTasks(tasks, filter, assignees, today), [tasks, filter, assignees, today]);
  const summary = useMemo(
    () => summarizeTasks(filterTasksForSummary(tasks, filter, assignees, today), assignees, { today, vendedor: filter.vendedor }),
    [tasks, filter, assignees, today],
  );

  // Enlace directo: /panel/tareas?task=<id> abre esa tarea y la enfoca.
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = parseTareasTab(searchParams.get("tab"));
  const irA = (t: TareasTab, f: TaskFilterValue = filter) => {
    const qs = serializeTaskParams(f, searchParams.get("task"), t);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const linkedId = searchParams.get("task");
  const linkedRef = useRef<HTMLDivElement | null>(null);
  const hasScrolledRef = useRef(false);
  const [linkedApplied, setLinkedApplied] = useState(false);
  const linkedMissing = !!linkedId && !loading && !error && !tasks.some((t) => t.task_id === linkedId);
  const linkedHidden  = !!linkedId && !loading && !error && !linkedMissing && !filtered.some((t) => t.task_id === linkedId);

  useEffect(() => {
    if (!linkedId || loading || linkedApplied) return;
    if (tasks.some((t) => t.task_id === linkedId)) setExpandedId(linkedId);
    setLinkedApplied(true);
  }, [linkedId, loading, linkedApplied, tasks]);

  useEffect(() => {
    if (!hasScrolledRef.current && expandedId === linkedId && linkedRef.current) {
      linkedRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      hasScrolledRef.current = true;
    }
  }, [expandedId, linkedId, filtered]);

  const { perms } = useAuth();
  const editaTrade = canEdit(perms, "trade");

  const handleResolve = async (taskId: string, nota: string) => {
    const { error: e } = await resolveTask(taskId, nota);
    if (e) { alert("No se pudo completar la tarea: " + e); return; }
    refetch();
  };

  return (
    <>
      {/* Header */}
      <div>
        <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600, letterSpacing: "var(--tracking-tight)" }}>
          Tareas
        </h1>
        <p className="text-muted text-sm" style={{ marginTop: "4px" }}>
          Anomalías y acciones pendientes
        </p>
      </div>

      <Segmented<TareasTab> ariaLabel="Vista de tareas" value={tab} onChange={(t) => irA(t)} style={{ maxWidth: "320px" }}
        options={[{ value: "tareas", label: "Tareas" }, { value: "analiticas", label: "Analíticas" }]} />

      {tab === "analiticas" && !loading && !error && (
        <TaskSummaryPanel summary={summary} onPick={(patch) => irA("tareas", { ...filter, ...patch })} />
      )}

      {tab === "tareas" && (
      <>
      {/* Filter chips */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {STATUS_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            className={`filter-chip ${filter.status === key ? "active" : ""}`}
            onClick={() => setFilter({ ...filter, status: key })}
          >
            {label}
          </button>
        ))}
      </div>

      </>
      )}

      {/* Filtros */}
      <div className="card" style={{ padding: "12px", display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "flex-end" }}>
        <TaskFilters value={filter} onChange={setFilter} options={options} vendedorDisabled={vendedorDisabled} />
        <GeoFilters items={tasks} value={filter.geo} onChange={(geo) => setFilter({ ...filter, geo })} />
        {hasActiveFilters(filter) && (
          <button className="filter-chip" onClick={() => setFilter({ ...DEFAULT_TASK_FILTER, status: filter.status })} style={{ marginLeft: "auto" }}>
            Limpiar
          </button>
        )}
      </div>

      {tab === "tareas" && (
      <>
      {!loading && !error && (hasActiveFilters(filter) || filter.status !== DEFAULT_TASK_FILTER.status) && (
        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
          <span>{describeTaskFilter(filter, options, filtered.length)}</span>
          <button className="filter-chip" onClick={() => setFilter(DEFAULT_TASK_FILTER)}>Quitar filtros</button>
        </div>
      )}

      </>
      )}

      {assigneesError && (
        <div className="card" style={{ padding: "10px 12px", fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>
          No se pudieron cargar los vendedores; el filtro por vendedor está deshabilitado.
        </div>
      )}

      {tab === "tareas" && (
      <>
      {linkedMissing && (
        <div className="card" style={{ padding: "10px 12px", fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>
          La tarea enlazada no está disponible.
        </div>
      )}
      {linkedHidden && (
        <div className="card" style={{ padding: "10px 12px", fontSize: "var(--text-sm)", color: "var(--text-muted)" }}>
          La tarea enlazada está oculta por los filtros activos.{" "}
          <button className="filter-chip" onClick={() => setFilter({ ...DEFAULT_TASK_FILTER, status: "all" })}>Limpiar filtros</button>
        </div>
      )}

      {/* Loading / error states */}
      {error && (
        <div className="empty-state">
          <ClipboardList size={44} style={{ opacity: 0.2 }} />
          <div className="empty-title">Error al cargar tareas</div>
          <div className="empty-desc">{String(error)}</div>
        </div>
      )}

      {loading && (
        <div role="status" aria-live="polite">
          <span className="sr-only">Cargando tareas…</span>
          <SkeletonTaskList />
        </div>
      )}

      {/* Task list */}
      {!loading && !error && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {filtered.length === 0 && (
            <div className="empty-state">
              <CheckCircle2 size={44} style={{ opacity: 0.2 }} />
              <div className="empty-title">Sin tareas</div>
              <div className="empty-desc">No hay tareas con este filtro.</div>
            </div>
          )}

          {filtered.map((task: FullTaskRow) => {
            const isExpanded  = expandedId === task.task_id;

            return (
              <div
                key={task.task_id}
                ref={task.task_id === linkedId ? linkedRef : undefined}
                className="card"
                style={{
                  padding: "16px",
                  cursor: "pointer",
                  opacity: task.status === "resolved" ? 0.65 : 1,
                  borderColor: task.task_id === linkedId ? "var(--accent)" : task.status === "open" ? "var(--danger-bg)" : "var(--border)",
                }}
                onClick={() => setExpandedId(isExpanded ? null : task.task_id)}
              >
                {/* Row 1: title/store (el estado ya lo dicen el badge y el borde) */}
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--text-primary)" }}>
                      {task.title ? taskTitleLabel(task.title) : taskTypeLabel(task.task_type)}
                    </div>
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: "1px" }}>
                      {[task.client_name, task.store_name, task.created_by_name].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
                    <ChevronRight
                      size={14}
                      color="var(--text-muted)"
                      style={{
                        transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                        transition: "transform 150ms ease",
                      }}
                    />
                  </div>
                </div>

                {/* Row 2: time + status */}
                <div
                  style={{
                    display: "flex",
                    gap: "10px",
                    fontSize: "var(--text-2xs)",
                    color: "var(--text-muted)",
                    alignItems: "center",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <Clock size={11} />
                    {relativeTime(task.created_at)}
                  </span>
                  <span>{taskTypeLabel(task.task_type)}</span>
                  {task.resolution_note && (
                    <span
                      style={{ display: "flex", alignItems: "center", gap: "4px" }}
                      title="Tiene comentario de cierre"
                    >
                      <MessageSquare size={11} />
                      Con comentario
                    </span>
                  )}
                  <span style={{ marginLeft: "auto" }}>
                    <span className={STATUS_BADGE[task.status]}>
                      {STATUS_LABEL[task.status]}
                    </span>
                  </span>
                </div>

                {/* Expanded: description + action */}
                {isExpanded && (
                  <div
                    style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px solid var(--border)" }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p
                      style={{
                        fontSize: "var(--text-sm)",
                        color: "var(--text-secondary)",
                        lineHeight: 1.6,
                        marginBottom: "14px",
                      }}
                    >
                      {task.description ?? "Sin descripción."}
                    </p>

                    {task.source_visit_id && <TaskVisitDetail visitId={task.source_visit_id} />}

                    <TaskResolutionNote
                      task={task}
                      onResolve={(nota) => handleResolve(task.task_id, nota)}
                      onSaved={refetch}
                      readOnly={!editaTrade}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      </>
      )}

      {tab === "analiticas" && loading && (
        <div role="status" aria-live="polite">
          <span className="sr-only">Cargando analíticas…</span>
          <SkeletonTaskList />
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </>
  );
}

export default function TareasPage() {
  return (
    <Suspense fallback={<TareasSkeleton />}>
      <TareasPageInner />
    </Suspense>
  );
}
