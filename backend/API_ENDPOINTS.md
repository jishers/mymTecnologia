# API backend

## Módulos

| Módulo | Base | Notas |
|--------|------|-------|
| Productos | `/api/productos` | CRUD, stock bajo, rankings |
| Categorías | `/api/categorias` | CRUD |
| Marcas | `/api/marcas` | CRUD |
| Proveedores | `/api/proveedores` | CRUD |
| Compras | `/api/compras` | Listado, detalle, registro |
| Facturas | `/api/facturas` | Por venta, listado, PDF |
| Clientes | `/api/clientes` | CRUD |
| Ventas | `/api/ventas` | Listado, registro, estado |
| Operaciones datos | `/api/operaciones-datos` | Importaciones / exportaciones |
| Auth | `/api/auth` | Registro, login, token |
| Usuarios | `/api/usuarios` | CRUD (auth) |
| Roles | `/api/roles` | CRUD |
| Permisos | `/api/permisos` | CRUD |

## Clientes

- `GET /api/clientes` — `?estado=`
- `GET /api/clientes/:id`
- `POST /api/clientes`
- `PUT /api/clientes/:id`
- `DELETE /api/clientes/:id`

## Ventas

- `POST /api/ventas` — body: `id_cliente`, `metodo_pago`, `productos[]`
- `GET /api/ventas` — `page`, `limit`, `estado`, fechas, `id_cliente`
- `GET /api/ventas/:id`
- `PATCH /api/ventas/:id/estado` — `Pendiente` \| `Pagado` \| `Entregado` \| `Cancelado`

## Operaciones de datos

- `GET /api/operaciones-datos` — filtros: tipo, usuario, tabla, fechas, tipo_archivo

## Compras

- `GET /api/compras` — filtros: `estado`, `id_proveedor`, fechas
- `GET /api/compras/:id`

## Facturas

- `POST /api/facturas` — `{ id_venta }`
- `GET /api/facturas`
- `GET /api/facturas/:id`
- `GET /api/facturas/:id/pdf`

## Arranque

```bash
npm run dev
npm start
```

App en `src/app.js`, entrada `src/server.js`.
