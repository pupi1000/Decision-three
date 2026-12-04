# Propuesta de Arquitectura Comercial SaaS, Pagos y Seguridad — DecisionTree Pro

**Versión Base Actual:** `v5.0.0` (Producción) | **Hoja de Ruta Comercial:** `v6.0.0` (*Cloud Hybrid*)  
**Objetivo:** Evolucionar DecisionTree Pro de una aplicación web estática (`v5.0.0`) a un Micro-SaaS rentable (`v6.0.0`) protegiendo la propiedad intelectual de sus algoritmos cuantitativos.

---

## 1. Visión de Transición (De Web Estática a Micro-SaaS Híbrido)

Actualmente, DecisionTree Pro ejecuta el 100% de su lógica en el navegador (`tree_engine.js`). Si bien esto ofrece latencia cero y ejecución local `file:///`, expone los algoritmos propietarios (cálculo de **VEIP**, **VEIM**, **Análisis Bayesiano** y **Teoría de Utilidad**) en texto plano al usuario final y limita la monetización.

La transición hacia un **Micro-SaaS Híbrido** propone:
- **Mantener en el Cliente:** El lienzo interactivo SVG (`canvas_ui.js`), la edición rápida de nodos, el zoom/pan, el minimapa y el Rollback básico (plan **Free**), garantizando una experiencia fluida sin latencia de red.
- **Migrar al Servidor (Edge Functions):** Los motores analíticos de alto valor (**VEIP**, **VEIM**, **Bayes**, exportación avanzada y almacenamiento en la nube), accesibles únicamente para usuarios autenticados con plan **Pro** activo.

---

## 2. Arquitectura Híbrida Propuesta

La arquitectura integra un Frontend ligero, **Supabase** (Autenticación, Base de Datos PostgreSQL con RLS y Edge Functions en Deno/TypeScript) y una pasarela de pagos internacional (**Whop** o **Lemon Squeezy** como *Merchant of Record*).

```mermaid
sequenceDiagram
    actor U as Usuario (Navegador)
    participant FE as Frontend (canvas_ui.js)
    participant AUTH as Supabase Auth
    participant DB as Supabase PostgreSQL (RLS)
    participant EF as Supabase Edge Functions
    participant PAY as Pasarela (Whop / Lemon Squeezy)

    U->>FE: Clic en "Calcular VEIP / VEIM"
    FE->>AUTH: Verifica sesión JWT
    AUTH-->>FE: Token JWT válido
    FE->>EF: POST /functions/v1/calculate-veip (JWT + JSON Árbol)
    EF->>DB: Consulta plan en tabla profiles (user_id)
    alt Plan === 'free'
        EF-->>FE: 403 Forbidden (Requiere Plan Pro)
        FE-->>U: Muestra Modal de Upgrade a Pro
        U->>PAY: Clic en "Actualizar a Pro" (Checkout Externo)
        PAY-->>U: Pago exitoso con tarjeta internacional
        PAY->>EF: Webhook POST (Firma HMAC / whsec_)
        EF->>EF: Verifica firma criptográfica
        EF->>DB: UPDATE profiles SET plan = 'pro'
        FE->>DB: Realtime / Reintento detecta plan = 'pro'
        FE-->>U: Desbloquea funciones Pro en tiempo real
    else Plan === 'pro'
        EF->>EF: Ejecuta algoritmo propietario VEIP/VEIM
        EF-->>FE: 200 OK (Resultados + Desglose)
        FE-->>U: Renderiza Modal VEIP/VEIM
    end
```

---

## 3. Modelo de Datos en la Nube (PostgreSQL / Supabase)

```sql
-- Tabla de perfiles de usuario y control de suscripción
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  customer_id TEXT,                -- ID del cliente en Whop / Lemon Squeezy
  subscription_status TEXT DEFAULT 'inactive',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de árboles de decisión guardados en la nube
CREATE TABLE public.decision_trees (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL DEFAULT 'Árbol sin título',
  optimize_mode TEXT NOT NULL DEFAULT 'max' CHECK (optimize_mode IN ('max', 'min')),
  tree_data JSONB NOT NULL,        -- Estructura JSON del árbol (sin campos transitorios _)
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 4. Modelo de Seguridad y Protección de Propiedad Intelectual

### 4.1 Políticas Row Level Security (RLS) en Supabase
Para evitar que un usuario malicioso modifique su propio plan (`free` $\rightarrow$ `pro`) desde la consola del navegador:
- **Lectura de perfil:** El usuario solo puede leer su propio registro (`auth.uid() = id`).
- **Bloqueo de actualización de `plan` desde el cliente:** Se revoca el permiso `UPDATE` sobre la columna `plan` para el rol `authenticated`. Únicamente el rol `service_role` (utilizado exclusivamente dentro de las Edge Functions tras validar un Webhook) puede actualizar el estado de suscripción.
- **Aislamiento de proyectos (`decision_trees`):**
  ```sql
  CREATE POLICY "Usuarios solo acceden a sus propios árboles"
  ON public.decision_trees
  FOR ALL
  USING (auth.uid() = user_id);
  ```

### 4.2 Verificación Criptográfica de Webhooks
El endpoint receptor de pagos (`webhook-payment`) debe validar la firma HMAC-SHA256 enviada en la cabecera HTTP (`X-Signature` / `whsec_`) utilizando el secreto compartido de la pasarela antes de procesar cualquier cambio en la base de datos. Cualquier petición sin firma válida es rechazada con `401 Unauthorized`.

### 4.3 Protección de Algoritmos y Frontend
1. **Algoritmos en Serverless / Edge Functions:** La lógica de `calculateVEIP`, `calculateVEIM` y `runBayes` se ejecuta exclusivamente en el servidor; el cliente solo recibe el resultado JSON final para renderizarlo.
2. **Ofuscación y CORS:** El código fuente del cliente (`canvas_ui.js`, `src/ui/`) se empaqueta, minifica y ofusca en el pipeline de despliegue, restringiendo las peticiones a las Edge Functions mediante cabeceras **CORS** estrictas al dominio oficial de producción.

---

## 5. Flujo de Monetización

1. **Adquisición (Plan Free):** El usuario utiliza el editor visual, construye árboles, ejecuta Rollback básico y gestiona múltiples páginas sin costo.
2. **Activación del Paywall:** Al intentar ejecutar una función avanzada (**VEIP**, **VEIM** o **Exportación Bayesiana XLSX**), la Edge Function valida su plan y retorna `403`. El frontend presenta un modal de conversión con los beneficios del **Plan Pro**.
3. **Checkout Internacional:** El usuario es redirigido al Checkout seguro de Whop / Lemon Squeezy (soporte global de tarjetas, impuestos y facturación automática) pasando su `user_id` en los metadatos.
4. **Desbloqueo en Tiempo Real:** Al completarse el pago, el Webhook actualiza `profiles.plan = 'pro'` en PostgreSQL. Gracias a **Supabase Realtime**, la interfaz del usuario detecta el cambio al instante y habilita los cálculos avanzados sin necesidad de recargar la página.
