# Nuestros Gastos

App (PWA) para cargar gastos en pareja, ver análisis por día/semana/mes/año, calcular el ahorro
con dólar blue online y llevar ahorros/inversiones cifrados (AES-256-GCM, clave maestra + clave de respaldo).

- Celu: pestaña **Cargar** (rápida). Compu: pestañas de análisis.
- Tema claro (blanco/naranja) y oscuro (negro/naranja).

```bash
npm install
npm run dev     # desarrollo
npm test        # tests
npm run build   # producción (dist/)
```

Estado actual: los datos se guardan en el dispositivo (localStorage). Próximo paso: sincronización con Supabase.
