import { generateRouteDates } from "./ingesta/routeDates";

// Simular una tienda que se visita todas las semanas (semanas 1, 2, 3, 4) los Miércoles (weekday=3)
const from = new Date("2026-07-01T00:00:00Z");
const to = new Date("2026-07-31T23:59:59Z");

const sch1234 = { weekdays: [3], weeks: [1, 2, 3, 4] };
const dates1234 = generateRouteDates(sch1234, from, to);
print("Fechas generadas para semanas [1, 2, 3, 4] en Julio 2026:");
print(dates1234);

const sch12345 = { weekdays: [3], weeks: [1, 2, 3, 4, 5] };
const dates12345 = generateRouteDates(sch12345, from, to);
print("\nFechas generadas para semanas [1, 2, 3, 4, 5] en Julio 2026:");
print(dates12345);

function print(msg: any) {
  console.log(msg);
}
