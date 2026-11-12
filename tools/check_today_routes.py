import os
from dotenv import load_dotenv
load_dotenv()
from supabase import create_client
from collections import Counter
import datetime

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

# 1. Users
users_resp = client.table("users").select("*").limit(5).execute()
print("=== USUARIOS (SAMPLE) ===")
print(users_resp.data)

# 2. Check Today's Date
today_str = datetime.date.today().isoformat()
print(f"\n=== FECHA DE HOY (Sistema): {today_str} ===")

# 3. Query routes
routes_resp = client.table("routes").select("*").execute()
routes = routes_resp.data
print(f"Total rutas registradas en la tabla 'routes': {len(routes)}")

if routes:
    print("\nEjemplo de registro de ruta:")
    print(routes[0])

dates_count = Counter([r["route_date"] for r in routes if "route_date" in r])
sorted_dates = sorted(dates_count.keys())

print("\n--- Fechas de rutas disponibles ---")
if sorted_dates:
    print(f"Ruta más antigua: {sorted_dates[0]}")
    print(f"Ruta más reciente: {sorted_dates[-1]}")
    print(f"\n¿Hay rutas para hoy ({today_str})?: {'SÍ' if today_str in dates_count else 'NO'}")
    if today_str in dates_count:
        print(f"Cantidad de rutas hoy: {dates_count[today_str]}")
    else:
        print("\nFechas cercanas a hoy:")
        for d in sorted_dates:
            if "2026-07-20" <= d <= "2026-08-05":
                print(f"  {d}: {dates_count[d]} rutas")
else:
    print("NO HAY RUTAS REGISTRADAS EN LA BD.")
