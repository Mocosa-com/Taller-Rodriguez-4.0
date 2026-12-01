// Pruebas de humo E2E contra una API real con el seed de desarrollo (npm run prisma:seed).
// Uso: node test/api-smoke.mjs http://127.0.0.1:3001/api/v1   (NUNCA contra produccion: crea datos de prueba)
const BASE = process.argv[2] ?? 'http://127.0.0.1:3001/api/v1';
let failures = 0, passed = 0;
const check = (name, cond, extra = '') => { if (cond) { passed++; console.log(`  ok  ${name}`); } else { failures++; console.log(`  FAIL ${name} ${extra}`); } };

async function call(method, path, { token, body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  if (cookie) headers.cookie = cookie;
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json, setCookie: res.headers.get('set-cookie') ?? '' };
}
const cookieOf = (setCookie) => (/tr_refresh=[^;]+/.exec(setCookie) ?? [''])[0];

console.log('== Salud y autenticacion');
check('health 200', (await call('GET', '/health')).status === 200);
check('ready 200', (await call('GET', '/health/ready')).status === 200);
check('sin token -> 401', (await call('GET', '/customers')).status === 401);
check('token basura -> 401', (await call('GET', '/customers', { token: 'abc.def.ghi' })).status === 401);
check('login malo -> 401', (await call('POST', '/auth/login', { body: { identifier: '00000000-0', password: 'incorrecta1' } })).status === 401);
const login = await call('POST', '/auth/login', { body: { identifier: '00000000-0', password: 'TallerLocal2026!' } });
check('login ok', login.status === 200 && login.json.accessToken, JSON.stringify(login.json));
check('cookie refresh HttpOnly+SameSite', /HttpOnly/i.test(login.setCookie) && /SameSite=Strict/i.test(login.setCookie) && /Path=\/api\/v1\/auth/i.test(login.setCookie), login.setCookie);
check('login no devuelve hash', !JSON.stringify(login.json).includes('passwordHash'));
const T = login.json.accessToken;
let cookie = cookieOf(login.setCookie);
check('me', (await call('GET', '/auth/me', { token: T })).json?.dui === '00000000-0');

console.log('== Validacion de entrada');
check('uuid invalido -> 400', (await call('GET', '/customers/xyz', { token: T })).status === 400);
const products0 = (await call('GET', '/products', { token: T })).json;
const rep = products0.find((p) => p.sku === 'REP-001');
const srv = products0.find((p) => p.sku === 'SRV-001');
check('PATCH producto con stock (asignacion masiva) -> 400', (await call('PATCH', `/products/${rep.id}`, { token: T, body: { stock: 9999 } })).status === 400);
check('PATCH cliente con id -> 400', (await call('PATCH', `/customers/00000000-0000-0000-0000-000000000001`, { token: T, body: { id: 'x' } })).status === 400);
check('precio negativo -> 400', (await call('POST', '/products', { token: T, body: { sku: 'X1', name: 'X', type: 'PRODUCTO', purchasePrice: -1, salePrice: 1, minimumStock: 0, maximumStock: 0, classification: 'Motor' } })).status === 400);

console.log('== Catalogos');
const sup = await call('POST', '/suppliers', { token: T, body: { name: 'Repuestos SV', phone: '2222-2222', location: 'San Salvador', supplierType: 'NACIONAL' } });
check('crear proveedor', sup.status === 201, JSON.stringify(sup.json));
const prod = await call('POST', '/products', { token: T, body: { sku: 'flt-01', name: 'Filtro de aceite', type: 'PRODUCTO', purchasePrice: 3, salePrice: 7.5, minimumStock: 2, maximumStock: 50, classification: 'Motor', supplierId: sup.json.id, initialStock: 30 } });
check('crear producto con stock inicial', prod.status === 201 && Number(prod.json.stock) === 30 && prod.json.sku === 'FLT-01', JSON.stringify(prod.json));
check('SKU duplicado -> 409', (await call('POST', '/products', { token: T, body: { sku: 'FLT-01', name: 'Otro', type: 'PRODUCTO', purchasePrice: 1, salePrice: 1, minimumStock: 0, maximumStock: 0, classification: 'Motor' } })).status === 409);
check('salida mayor al stock -> 409', (await call('POST', `/products/${prod.json.id}/stock-adjustments`, { token: T, body: { quantity: -31, reason: 'Prueba' } })).status === 409);
check('ajuste a servicio -> 400', (await call('POST', `/products/${srv.id}/stock-adjustments`, { token: T, body: { quantity: 1, reason: 'Prueba' } })).status === 400);
const cust = await call('POST', '/customers', { token: T, body: { name: 'Juan Perez', phone: '7777-7777', address: 'Soyapango', visitFrequency: 'FRECUENTE' } });
check('crear cliente', cust.status === 201 && cust.json.visitFrequency === 'FRECUENTE');
const custCcf = await call('POST', '/customers', { token: T, body: { name: 'Empresa SA', phone: '2200-0000', nit: '0614-010101-101-1', nrc: '123456-7' } });
const v1 = await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, plate: '', make: 'Toyota', model: 'Corolla', modelYear: 2018 } });
const v2 = await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, plate: null, make: 'Honda', model: 'Civic', modelYear: 2019 } });
check('dos vehiculos sin placa', v1.status === 201 && v2.status === 201 && v1.json.plate === null, JSON.stringify(v1.json));
const v3 = await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, plate: 'p123-456', make: 'Mazda', model: '3', modelYear: 2020 } });
check('placa normalizada', v3.json.plate === 'P123-456');
check('placa duplicada -> 409', (await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, plate: 'P123-456', make: 'Kia', model: 'Rio', modelYear: 2020 } })).status === 409);
check('ano futuro -> 400', (await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, make: 'Kia', model: 'Rio', modelYear: new Date().getFullYear() + 5 } })).status === 400);
const task = await call('POST', `/vehicles/${v1.json.id}/tasks`, { token: T, body: { description: 'Cambio de aceite' } });
check('agregar trabajo', task.status === 201 && task.json.workOrders[0].tasks[0].description === 'Cambio de aceite');

console.log('== Caja y facturacion');
const items = [{ productId: rep.id, quantity: 2 }, { productId: srv.id, quantity: 1 }];
check('facturar sin caja -> 409', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', items } })).status === 409);
const shift = await call('POST', '/cash/shifts', { token: T, body: { openingAmount: 100 } });
check('abrir caja', shift.status === 201 && Number(shift.json.expectedAmount) === 100);
check('segunda caja -> 409', (await call('POST', '/cash/shifts', { token: T, body: { openingAmount: 50 } })).status === 409);
const inv = await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, vehicleId: v1.json.id, type: 'CONSUMIDOR_FINAL', manualDiscountPercent: 10, items } });
check('factura con descuento manual', inv.status === 201 && inv.json.subtotal === '90' && inv.json.discount === '9' && inv.json.total === '81' && inv.json.taxableBase === '71.68' && inv.json.tax === '9.32', JSON.stringify(inv.json && { s: inv.json.subtotal, d: inv.json.discount, t: inv.json.total, b: inv.json.taxableBase, x: inv.json.tax, m: inv.json.message }));
check('codigo correlativo', /^FAC-\d{6}$/.test(inv.json.code));
check('vehiculo de otro cliente -> 422', (await call('POST', '/invoices', { token: T, body: { customerId: custCcf.json.id, vehicleId: v1.json.id, type: 'CONSUMIDOR_FINAL', items } })).status === 422);
check('CCF sin NRC -> 422', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CREDITO_FISCAL', items } })).status === 422);
check('CCF con NIT/NRC -> 201', (await call('POST', '/invoices', { token: T, body: { customerId: custCcf.json.id, type: 'CREDITO_FISCAL', items: [{ productId: srv.id, quantity: 1 }] } })).status === 201);
const stockBefore = Number((await call('GET', `/products/${rep.id}`, { token: T })).json.stock);
const over = await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', items: [{ productId: srv.id, quantity: 1 }, { productId: rep.id, quantity: stockBefore + 1 }] } });
check('stock insuficiente -> 409', over.status === 409, JSON.stringify(over.json));
check('rollback completo (stock intacto)', Number((await call('GET', `/products/${rep.id}`, { token: T })).json.stock) === stockBefore);
const offer = await call('POST', '/offers', { token: T, body: { name: 'Filtros 50%', discountPercent: 50, productId: prod.json.id, startsAt: '2020-01-01', endsAt: '2099-12-31' } });
check('crear oferta', offer.status === 201, JSON.stringify(offer.json));
const invOffer = await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: offer.json.id, items: [{ productId: prod.json.id, quantity: 2 }, { productId: srv.id, quantity: 1 }] } });
check('oferta solo al producto (15+20, desc 7.50)', invOffer.status === 201 && invOffer.json.discount === '7.5' && invOffer.json.total === '27.5', JSON.stringify(invOffer.json && { d: invOffer.json.discount, t: invOffer.json.total, m: invOffer.json.message }));
check('oferta + manual -> 400', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: offer.json.id, manualDiscountPercent: 5, items } })).status === 400);
const expired = await call('POST', '/offers', { token: T, body: { name: 'Vencida', discountPercent: 10, startsAt: '2020-01-01', endsAt: '2020-01-31' } });
check('oferta vencida -> 422', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: expired.json.id, items } })).status === 422);
// Ofertas de un solo dia: las fechas son inclusivas en la zona horaria del negocio.
const dayIn = (offsetDays) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/El_Salvador' }).format(new Date(Date.now() + offsetDays * 86_400_000));
const hoy = dayIn(0), ayer = dayIn(-1), manana = dayIn(1);
const srvItems = [{ productId: srv.id, quantity: 1 }];
const oneDay = await call('POST', '/offers', { token: T, body: { name: 'Solo hoy', discountPercent: 50, startsAt: hoy, endsAt: hoy } });
const invOneDay = await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: oneDay.json.id, items: srvItems } });
check('oferta de un solo dia funciona ese dia', invOneDay.status === 201 && Number(invOneDay.json.discount) === 10 && Number(invOneDay.json.total) === 10, JSON.stringify(invOneDay.json));
const soloAyer = await call('POST', '/offers', { token: T, body: { name: 'Solo ayer', discountPercent: 50, startsAt: ayer, endsAt: ayer } });
check('oferta de un dia ya pasado -> 422', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: soloAyer.json.id, items: srvItems } })).status === 422);
const soloManana = await call('POST', '/offers', { token: T, body: { name: 'Solo manana', discountPercent: 50, startsAt: manana, endsAt: manana } });
check('oferta que aun no inicia -> 422', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: soloManana.json.id, items: srvItems } })).status === 422);
const extended = await call('PATCH', `/offers/${soloAyer.json.id}`, { token: T, body: { endsAt: hoy, discountPercent: 25, name: 'Extendida' } });
check('editar oferta (extender, % y nombre)', extended.status === 200 && extended.json.name === 'Extendida' && Number(extended.json.discountPercent) === 25 && String(extended.json.endsAt).startsWith(hoy), JSON.stringify(extended.json));
check('oferta extendida se puede usar', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: soloAyer.json.id, items: srvItems } })).status === 201);
check('editar fin antes del inicio -> 400', (await call('PATCH', `/offers/${oneDay.json.id}`, { token: T, body: { endsAt: ayer } })).status === 400);
check('editar con % invalido -> 400', (await call('PATCH', `/offers/${oneDay.json.id}`, { token: T, body: { discountPercent: 150 } })).status === 400);
await call('PATCH', `/offers/${oneDay.json.id}`, { token: T, body: { discountPercent: 10 } });
check('factura conserva su descuento tras editar la oferta', Number((await call('GET', `/invoices/${invOneDay.json.id}`, { token: T })).json.discount) === 10);
const off = await call('PATCH', `/offers/${oneDay.json.id}`, { token: T, body: { active: false } });
check('desactivar oferta', off.status === 200 && off.json.active === false);
check('oferta desactivada -> 422', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', offerId: oneDay.json.id, items: srvItems } })).status === 422);
check('reactivar oferta', (await call('PATCH', `/offers/${oneDay.json.id}`, { token: T, body: { active: true } })).json?.active === true);

console.log('== Concurrencia (20 ventas simultaneas de 2 unidades con stock 28)');
const before = Number((await call('GET', `/products/${prod.json.id}`, { token: T })).json.stock);
const results = await Promise.all(Array.from({ length: 20 }, () => call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', items: [{ productId: prod.json.id, quantity: 2 }] } })));
const ok = results.filter((r) => r.status === 201).length;
const after = Number((await call('GET', `/products/${prod.json.id}`, { token: T })).json.stock);
check(`ventas exitosas ${ok}, stock ${before} -> ${after}`, after === before - ok * 2 && after >= 0 && ok === Math.min(20, Math.floor(before / 2)), JSON.stringify(results.filter((r) => r.status !== 201).slice(0, 2).map((r) => r.json)));
check('codigos unicos', new Set(results.filter((r) => r.status === 201).map((r) => r.json.code)).size === ok);

console.log('== Anulacion');
const active1 = (await call('GET', '/cash/active', { token: T })).json;
const stockRep1 = Number((await call('GET', `/products/${rep.id}`, { token: T })).json.stock);
const an1 = await call('POST', `/invoices/${inv.json.id}/annul`, { token: T, body: { reason: 'Error de cobro' } });
const an2 = await call('POST', `/invoices/${inv.json.id}/annul`, { token: T, body: { reason: 'Repetida' } });
const stockRep2 = Number((await call('GET', `/products/${rep.id}`, { token: T })).json.stock);
const active2 = (await call('GET', '/cash/active', { token: T })).json;
check('anulada', an1.status === 200 && an1.json.status === 'ANULADA');
check('idempotente (stock +2 una sola vez)', an2.status === 200 && stockRep2 === stockRep1 + 2, `${stockRep1} -> ${stockRep2}`);
check('caja esperada -81', Number(active1.expectedAmount) - Number(active2.expectedAmount) === 81);

console.log('== Vehiculos: fecha de salida y eliminacion');
check('salida antes del ingreso -> 400', (await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, make: 'Kia', model: 'Rio', modelYear: 2020, intakeAt: '2026-10-10', estimatedExitOn: '2026-10-09' } })).status === 400);
const vExit = await call('POST', '/vehicles', { token: T, body: { customerId: cust.json.id, make: 'Kia', model: 'Rio', modelYear: 2020, intakeAt: '2026-10-10', estimatedExitOn: '2026-10-10' } });
check('salida el mismo dia del ingreso', vExit.status === 201 && String(vExit.json.estimatedExitOn).startsWith('2026-10-10'), JSON.stringify(vExit.json));
check('editar salida antes del ingreso -> 400', (await call('PATCH', `/vehicles/${vExit.json.id}`, { token: T, body: { estimatedExitOn: '2026-10-01' } })).status === 400);
const vExit2 = await call('PATCH', `/vehicles/${vExit.json.id}`, { token: T, body: { estimatedExitOn: '2026-10-15' } });
check('editar salida posterior', vExit2.status === 200 && String(vExit2.json.estimatedExitOn).startsWith('2026-10-15'));
check('mover ingreso despues de la salida -> 400', (await call('PATCH', `/vehicles/${vExit.json.id}`, { token: T, body: { intakeAt: '2026-10-20' } })).status === 400);
check('quitar fecha de salida', (await call('PATCH', `/vehicles/${vExit.json.id}`, { token: T, body: { estimatedExitOn: null } })).json?.estimatedExitOn === null);
await call('POST', `/vehicles/${vExit.json.id}/tasks`, { token: T, body: { description: 'Cambio de aceite' } });
check('eliminar vehiculo sin facturas (con trabajos)', (await call('DELETE', `/vehicles/${vExit.json.id}`, { token: T })).status === 204);
check('vehiculo eliminado -> 404', (await call('GET', `/vehicles/${vExit.json.id}`, { token: T })).status === 404);
const delFact = await call('DELETE', `/vehicles/${v1.json.id}`, { token: T });
check('vehiculo con facturas no se elimina -> 409', delFact.status === 409, JSON.stringify(delFact.json));

console.log('== Clientes y factura rapida');
const cDui = await call('POST', '/customers', { token: T, body: { name: 'Persona Dui', phone: '71234567', dui: '045678901', nit: '06142301851021', nrc: '1234567' } });
check('cliente normaliza DUI/NIT/NRC/telefono', cDui.status === 201 && cDui.json.dui === '04567890-1' && cDui.json.nit === '0614-230185-102-1' && cDui.json.nrc === '123456-7' && cDui.json.phone === '7123-4567', JSON.stringify(cDui.json));
const dupDui = await call('POST', '/customers', { token: T, body: { name: 'Otra Persona', phone: '7000-0002', dui: '04567890-1' } });
check('DUI repetido -> 409', dupDui.status === 409, JSON.stringify(dupDui.json));
check('editar otro cliente con DUI repetido -> 409', (await call('PATCH', `/customers/${cust.json.id}`, { token: T, body: { dui: '04567890-1' } })).status === 409);
check('editar cliente conservando su DUI', (await call('PATCH', `/customers/${cDui.json.id}`, { token: T, body: { dui: '04567890-1', name: 'Persona Dui' } })).status === 200);
check('NIT invalido -> 400', (await call('POST', '/customers', { token: T, body: { name: 'Nit Malo', phone: '7000-0003', nit: '123' } })).status === 400);
check('NRC invalido -> 400', (await call('POST', '/customers', { token: T, body: { name: 'Nrc Malo', phone: '7000-0003', nrc: '1' } })).status === 400);
check('DUI de cliente invalido -> 400', (await call('POST', '/customers', { token: T, body: { name: 'Dui Malo', phone: '7000-0003', dui: '123' } })).status === 400);
const walkItems = [{ productId: srv.id, quantity: 1 }];
const walk = await call('POST', '/invoices', { token: T, body: { customerName: 'Cliente de Paso', type: 'CONSUMIDOR_FINAL', items: walkItems } });
check('factura a cliente escrito a mano', walk.status === 201 && walk.json.customerId === null && walk.json.customerName === 'Cliente de Paso', JSON.stringify(walk.json));
check('factura registrada guarda nombre del cliente', (await call('GET', '/invoices', { token: T })).json.some((i) => i.customerId === cust.json.id && i.customerName === 'Juan Perez'));
check('CCF a cliente escrito -> 422', (await call('POST', '/invoices', { token: T, body: { customerName: 'Empresa X', type: 'CREDITO_FISCAL', items: walkItems } })).status === 422);
check('vehiculo con cliente escrito -> 422', (await call('POST', '/invoices', { token: T, body: { customerName: 'Pepe', vehicleId: v1.json.id, type: 'CONSUMIDOR_FINAL', items: walkItems } })).status === 422);
check('sin cliente ni nombre -> 400', (await call('POST', '/invoices', { token: T, body: { type: 'CONSUMIDOR_FINAL', items: walkItems } })).status === 400);
check('cliente y nombre a la vez -> 400', (await call('POST', '/invoices', { token: T, body: { customerId: cust.json.id, customerName: 'Otro', type: 'CONSUMIDOR_FINAL', items: walkItems } })).status === 400);
check('abrir caja sin monto -> 400', (await call('POST', '/cash/shifts', { token: T, body: {} })).status === 400);

console.log('== Roles');
for (const phone of ['1234-5678', '7000-111', '7000-11112', '9999-9999']) check(`telefono invalido ${phone} -> 400`, (await call('POST', '/users', { token: T, body: { name: 'Tel Malo', dui: '33333333-3', phone, role: 'MECANICO', baseSalary: 400, hiredAt: '2026-01-01', password: 'Telefono2026' } })).status === 400);
check('porcentaje > 100 -> 400', (await call('POST', '/users', { token: T, body: { name: 'Pct Malo', dui: '33333333-3', phone: '7000-0000', role: 'MECANICO', baseSalary: 400, commissionPercent: 101, hiredAt: '2026-01-01', password: 'Porcent2026' } })).status === 400);
check('correo invalido -> 400', (await call('POST', '/users', { token: T, body: { name: 'Mail Malo', dui: '33333333-3', phone: '7000-0000', email: 'no-es-correo', role: 'MECANICO', baseSalary: 400, hiredAt: '2026-01-01', password: 'Correo2026x' } })).status === 400);
check('perfil con telefono invalido -> 400', (await call('PATCH', '/auth/me', { token: T, body: { phone: '123' } })).status === 400);
check('crear empleado con contrasena debil -> 400', (await call('POST', '/users', { token: T, body: { name: 'Mec', dui: '012345678', phone: '7', role: 'MECANICO', baseSalary: 400, hiredAt: '2026-01-01', password: '123' } })).status === 400);
const mec = await call('POST', '/users', { token: T, body: { name: 'Mecanico Uno', dui: '012345678', phone: '7000-1111', role: 'MECANICO', baseSalary: 400, hiredAt: '2026-01-01', password: 'Mecanico2026' } });
check('crear empleado (DUI normalizado)', mec.status === 201 && mec.json.dui === '01234567-8' && !('passwordHash' in mec.json), JSON.stringify(mec.json));
const mlog = await call('POST', '/auth/login', { body: { identifier: '01234567-8', password: 'Mecanico2026' } });
const M = mlog.json.accessToken;
check('mecanico no ve facturas -> 403', (await call('GET', '/invoices', { token: M })).status === 403);
check('mecanico no factura -> 403', (await call('POST', '/invoices', { token: M, body: { customerId: cust.json.id, type: 'CONSUMIDOR_FINAL', items } })).status === 403);
check('mecanico no crea usuarios -> 403', (await call('POST', '/users', { token: M, body: {} })).status === 403);
check('mecanico no cambia placa -> 403', (await call('PATCH', `/vehicles/${v1.json.id}`, { token: M, body: { plate: 'X1' } })).status === 403);
check('mecanico cambia estado', (await call('PATCH', `/vehicles/${v1.json.id}`, { token: M, body: { status: 'EN_ESPERA', diagnosis: 'Fuga' } })).status === 200);
check('mecanico no elimina vehiculos -> 403', (await call('DELETE', `/vehicles/${v1.json.id}`, { token: M })).status === 403);
check('mecanico no anula pagos -> 403', (await call('POST', '/salary-payments/00000000-0000-0000-0000-00000000ffff/annul', { token: M, body: { reason: 'xxx' } })).status === 403);
const users = (await call('GET', '/users', { token: M })).json;
check('mecanico no ve salarios de otros', users.every((u) => u.baseSalary === undefined && u.dui === undefined));
const admin2 = await call('POST', '/users', { token: T, body: { name: 'Admin Dos', dui: '11111111-1', phone: '2111-1111', role: 'ADMINISTRADOR', baseSalary: 500, hiredAt: '2026-01-01', password: 'AdminDos2026' } });
const A = (await call('POST', '/auth/login', { body: { identifier: '11111111-1', password: 'AdminDos2026' } })).json.accessToken;
const sup2 = await call('POST', '/users', { token: A, body: { name: 'Super Falso', dui: '22222222-2', phone: '2222-2222', role: 'SUPER_USUARIO', baseSalary: 1, hiredAt: '2026-01-01', password: 'Super20266' } });
check('admin no crea super -> 403', sup2.status === 403, sup2.status + JSON.stringify(sup2.json));
check('admin no cambia contrasena ajena -> 403', (await call('PATCH', `/users/${mec.json.id}`, { token: A, body: { password: 'Nueva2026x' } })).status === 403);
const adminEdit = await call('PATCH', `/users/${admin2.json.id}`, { token: A, body: { name: 'Admin Dos', role: 'ADMINISTRADOR', phone: '+503 6123 4567' } });
check('admin edita su ficha (telefono normalizado)', adminEdit.status === 200 && adminEdit.json.phone === '6123-4567', JSON.stringify(adminEdit.json));
const me = (await call('GET', '/auth/me', { token: T })).json;
check('no puede desactivarse a si mismo -> 400', (await call('DELETE', `/users/${me.id}`, { token: T })).status === 400);
check('desactivar mecanico', (await call('DELETE', `/users/${mec.json.id}`, { token: T })).status === 204);
check('token de usuario desactivado -> 401', (await call('GET', '/customers', { token: M })).status === 401);

console.log('== Personal');
const pay = await call('POST', '/salary-payments', { token: T, body: { employeeId: admin2.json.id, periodMonth: '2026-10', periodType: 'MENSUAL', amount: 500 } });
check('pago de sueldo', pay.status === 201 && pay.json.annulledAt === null);
const payPath = `/salary-payments/${pay.json.id}`;
const payEdit = await call('PATCH', payPath, { token: T, body: { amount: 450.5, detail: 'Corregido' } });
check('editar pago', payEdit.status === 200 && Number(payEdit.json.amount) === 450.5 && payEdit.json.period === 'Octubre 2026' && payEdit.json.detail === 'Corregido', JSON.stringify(payEdit.json));
check('editar pago monto negativo -> 400', (await call('PATCH', payPath, { token: T, body: { amount: -1 } })).status === 400);
check('anular pago sin motivo -> 400', (await call('POST', `${payPath}/annul`, { token: T, body: { reason: '' } })).status === 400);
const payAnnul = await call('POST', `${payPath}/annul`, { token: T, body: { reason: 'Monto equivocado' } });
check('anular pago', payAnnul.status === 200 && payAnnul.json.annulledAt && payAnnul.json.annulReason === 'Monto equivocado' && payAnnul.json.annulledBy?.name, JSON.stringify(payAnnul.json));
check('doble anulacion -> 409', (await call('POST', `${payPath}/annul`, { token: T, body: { reason: 'Otra vez' } })).status === 409);
check('editar pago anulado -> 409', (await call('PATCH', payPath, { token: T, body: { amount: 1 } })).status === 409);
check('pago inexistente -> 404', (await call('PATCH', '/salary-payments/00000000-0000-0000-0000-00000000ffff', { token: T, body: { amount: 1 } })).status === 404);
check('pago anulado sigue en historial', (await call('GET', '/salary-payments', { token: T })).json.some((p) => p.id === pay.json.id && p.annulledAt));
const vac = await call('POST', '/vacations', { token: T, body: { employeeId: admin2.json.id, startsOn: '2026-11-01', endsOn: '2026-11-10', type: 'Vacacion Anual' } });
check('vacacion 10 dias', vac.status === 201 && vac.json.totalDays === 10);
check('vacacion fechas invertidas -> 400', (await call('POST', '/vacations', { token: T, body: { employeeId: admin2.json.id, startsOn: '2026-11-10', endsOn: '2026-11-01', type: 'X' } })).status === 400);
check('reporte de cliente', (await call('POST', '/reports', { token: T, body: { customerId: cust.json.id, type: 'Incidencia', notes: 'Llego tarde' } })).status === 201);

console.log('== Cierre de caja');
const close = await call('POST', `/cash/shifts/${active2.id}/close`, { token: T, body: { countedAmount: 150, notes: 'Arqueo' } });
check('cerrar caja', close.status === 200 && close.json.status === 'CERRADA');
check('doble cierre -> 409', (await call('POST', `/cash/shifts/${active2.id}/close`, { token: T, body: { countedAmount: 1 } })).status === 409);

console.log('== Sesiones');
const r1 = await call('POST', '/auth/refresh', { cookie });
check('refresh con cookie', r1.status === 200 && r1.json.accessToken);
const cookie2 = cookieOf(r1.setCookie);
check('refresh rota la cookie', cookie2 && cookie2 !== cookie);
check('logout', (await call('POST', '/auth/logout', { cookie: cookie2 })).status === 204);
check('refresh tras logout -> 401', (await call('POST', '/auth/refresh', { cookie: cookie2 })).status === 401);
check('cambio de contrasena con actual incorrecta -> 400', (await call('PATCH', '/auth/me/password', { token: T, body: { currentPassword: 'mala', newPassword: 'OtraClave2026' } })).status === 400);

console.log('== Fuerza bruta');
let locked = false;
for (let i = 0; i < 6; i++) { const r = await call('POST', '/auth/login', { body: { identifier: '11111111-1', password: 'malaclave' + i } }); if (r.json?.message?.includes('bloqueada')) locked = true; }
const goodAfterLock = await call('POST', '/auth/login', { body: { identifier: '11111111-1', password: 'AdminDos2026' } });
check('cuenta bloqueada tras 5 fallos', locked || goodAfterLock.status === 401, JSON.stringify(goodAfterLock.json));
let limited = false;
for (let i = 0; i < 12; i++) { if ((await call('POST', '/auth/login', { body: { identifier: 'nadie', password: 'x' } })).status === 429) limited = true; }
check('rate limit de login -> 429', limited);

console.log(`\n${passed} correctas, ${failures} fallidas`);
process.exit(failures ? 1 : 0);
