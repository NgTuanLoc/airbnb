import { useQuery } from "@tanstack/react-query";
import { servicesQuery } from "../api/session";
import { lookOf } from "../lib/services";
import { Status } from "./StatusIcon";

// Each service's light: its mark and a word, never the colour alone; the time it took to answer on hover.
export function ServiceLights() {
  const services = useQuery(servicesQuery);
  return (
    <section aria-labelledby="services-heading">
      <h2 id="services-heading" className="text-title font-semibold">
        Services
      </h2>
      {services.isPending && <p className="mt-2 text-muted">Checking…</p>}
      {services.isError && <p className="mt-2 text-muted">Couldn't check the services.</p>}
      <ul aria-label="Services" aria-busy={services.isPending} className="mt-1">
        {services.data?.map(({ name, status, latencyMs }) => {
          const { word, kind } = lookOf(status);
          return (
            <li
              key={name}
              title={`${latencyMs} ms`}
              className="flex items-center justify-between gap-3 border-t border-hairline py-2.5 first:border-t-0"
            >
              <span className="truncate font-medium">{name}</span>
              <Status kind={kind}>
                <span className="text-muted">{word}</span>
              </Status>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
