# cf-vcap-extractor

Extrae `VCAP_SERVICES` de `cf env <app>` y lo copia al portapapeles o lo sincroniza en los `default-env.json` del proyecto (raíz y router local).

## Instalación

```sh
npm install && npm link   # expone el comando `cf-vcap`
```

Requiere Node ≥ 18.3 y el CF CLI con sesión iniciada (`cf login`, target org/space correcto).

## Uso

```sh
cf-vcap <app>                 # copia VCAP_SERVICES al portapapeles (comportamiento original)
cf-vcap <app> -m              # ídem, minificado
cf-vcap <app> -w              # actualiza VCAP_SERVICES en todos los default-env.json encontrados
cf-vcap <app> -w -n           # dry-run: muestra qué archivos tocaría
cf-vcap <app> -t . -t app/router   # solo esos archivos/directorios (implica -w)
cf-vcap <app> -s              # imprime el JSON por stdout
```

Con `-w`:

- Busca `default-env.json` desde el directorio actual hasta 3 niveles (ignora `node_modules`, `gen`, `dist`, …), de modo que raíz y router local se actualizan a la vez.
- Si no existe ninguno, crea `./default-env.json`.
- Reemplaza únicamente la clave `VCAP_SERVICES`; el resto (`PORT`, `destinations`, …) se conserva.
- Si un archivo no es JSON válido, aborta sin sobrescribirlo.
- Escribe con permisos `0600` y avisa si el archivo no está en `.gitignore` (contiene credenciales).

## ¿Sigue vigente `default-env.json`?

Depende del consumidor:

| Consumidor | Estado |
|---|---|
| **CAP (`@sap/cds`)** | **Deprecado.** La doc oficial indica usar `cds bind` (hybrid testing). |
| **`@sap/approuter` local** | Sigue leyéndolo (vía `@sap/xsenv`), requiere `NODE_ENV=development`. `default-services.json` es la alternativa para los servicios. |

La alternativa recomendada en CAP es no guardar credenciales en disco:

```sh
cds bind -a <app>                       # guarda solo la referencia en .cdsrc-private.json (perfil hybrid)
cds watch --profile hybrid
cds bind --exec -- npm start --prefix app/router   # el router recibe VCAP_SERVICES por entorno
```

Esta herramienta queda como puente para proyectos que aún dependen de `default-env.json` (p. ej. el router local).

## Tests

```sh
npm test
```
