import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { servicesQuery } from "../api/session";

type Look = { word: string; icon: LucideIcon; color: string };

const looks: Record<string, Look> = {
  healthy: { word: "Up", icon: CircleCheck, color: "text-good" },
  unhealthy: { word: "Unhealthy", icon: TriangleAlert, color: "text-warning" },
  down: { word: "Down", icon: CircleX, color: "text-critical" },
};

// Each service's light: a coloured icon and a word, never the colour alone.
export function ServiceLights() {
  const services = useQuery(servicesQuery);
  return (
    <section aria-labelledby="services-heading" className="grid gap-1.5">
      <h2 id="services-heading" className="px-2 text-sm text-slate">
        Services
      </h2>
      {services.isPending && <p className="px-2 text-sm text-slate">Checking…</p>}
      {services.isError && <p className="px-2 text-sm text-slate">Couldn't check the services.</p>}
      <ul aria-label="Services" aria-busy={services.isPending} className="grid">
        {services.data?.map(({ name, status, latencyMs }) => {
          const { word, icon: Icon, color } = looks[status] ?? looks.down;
          return (
            <li key={name} title={`${latencyMs} ms`} className="flex items-center justify-between gap-2 px-2 py-1 text-sm">
              <span className="truncate">{name}</span>
              <span className="flex shrink-0 items-center gap-1.5 text-slate">
                <Icon aria-hidden="true" className={`size-3.5 ${color}`} />
                {word}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
