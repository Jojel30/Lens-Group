// =========================================================
// 1. SUPABASE CLIENT Y VARIABLES GLOBALES
// =========================================================
const SUPABASE_URL = 'https://hxxnkqtyhxukobpycqci.supabase.co';
const SUPABASE_KEY = 'sb_publishable_8bOiKWpTHXaYYKWKfT4M-A_-q0xLmP3';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let baseDatosProductos = [];
const imagenesVTO = {};
let currentUser = null;
let currentUserProfile = null;

// Estado de la aplicación
let carrito = JSON.parse(localStorage.getItem('lensGroupCarrito')) || [];
let favoritos = JSON.parse(localStorage.getItem('lensGroupFavoritos')) || [];
actualizarContadorFavoritos();
actualizarContadorCarrito();
let categoriaActual = 'todos';
let formaActual = 'todas';
let busquedaActual = '';
let mostrarSoloFavoritos = false;

// Paginación
let currentPage = 1;
let totalPages = 1;
const ITEMS_PER_PAGE = 12;
let allProductsCount = 0;

// Referencias DOM
const contenedorCatalogo = document.getElementById('catalogo-dinamico');
const toast = document.getElementById('toast-notificacion');
const toastText = document.getElementById('toast-text');

// Variables para el espejo virtual
let lastLensTransform = { img: null, x: 0, y: 0, width: 0, height: 0, angle: 0 };
let currentProducto = null;

// 🔹 SVG ICONS
const svgCorazon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
const svgOjo = `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 5px;"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const svgCarritoMini = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>`;

// 🔹 Detección de página
const esPaginaFavoritos = window.location.pathname.includes('favoritos.html');
const esPaginaCarrito = window.location.pathname.includes('carrito.html');
mostrarSoloFavoritos = esPaginaFavoritos;

// =========================================================
// 2. FUNCIONES DE UTILIDAD
// =========================================================
function mostrarNotificacion(mensaje, tipo = 'info') {
    if (!toast) return;
    toastText.textContent = mensaje;
    toast.classList.add('mostrar');
    setTimeout(() => toast.classList.remove('mostrar'), 3000);
}

function actualizarContadorFavoritos() {
    const contadorFavs = document.getElementById('contador-favs');
    if (contadorFavs) contadorFavs.textContent = favoritos.length;
}

function actualizarContadorCarrito() {
    const contadores = document.querySelectorAll('#contador-carrito-nav, .cart-badge-number');
    contadores.forEach(c => {
        c.textContent = carrito.length;
        c.parentElement.style.transform = 'scale(1.2)';
        setTimeout(() => c.parentElement.style.transform = 'scale(1)', 200);
    });
}

// =========================================================
// 3. AUTENTICACIÓN Y PERFIL DE USUARIO
// =========================================================
async function loadUser() {
    const { data: { user } } = await supabaseClient.auth.getUser();
    currentUser = user;

    if (user) {
        const { data: profile } = await supabaseClient
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .single();
        currentUserProfile = profile;

        const userNameSpan = document.getElementById('user-name');
        if (userNameSpan) userNameSpan.textContent = profile?.name || user.email;

        const userMenuBtn = document.getElementById('user-menu-btn');
        const userDropdown = document.getElementById('user-dropdown');
        if (userMenuBtn && userDropdown) {
            userMenuBtn.addEventListener('click', (e) => {
                e.preventDefault();
                userDropdown.style.display = userDropdown.style.display === 'none' ? 'block' : 'none';
            });
            const logoutLink = document.getElementById('logout-link');
            if (logoutLink) {
                logoutLink.addEventListener('click', async (e) => {
                    e.preventDefault();
                    await supabaseClient.auth.signOut();
                    window.location.reload();
                });
            }
            
            // 👇 NUEVO: Agregar enlace de admin si corresponde
            if (profile && profile.role === 'admin') {
                if (!document.getElementById('admin-link')) {
                    const adminLink = document.createElement('a');
                    adminLink.id = 'admin-link';
                    adminLink.href = 'admin.html';
                    adminLink.textContent = '📊 Panel Admin';
                    adminLink.style.borderTop = '1px solid var(--border-color)';
                    adminLink.style.marginTop = '5px';
                    adminLink.style.paddingTop = '8px';
                    // Insertar antes del cierre de sesión
                    if (logoutLink) {
                        userDropdown.insertBefore(adminLink, logoutLink);
                    } else {
                        userDropdown.appendChild(adminLink);
                    }
                }
            }
        }

        await syncCartWithCloud();
    } else {
    // Usuario no autenticado
    const userNameSpan = document.getElementById('user-name');
    if (userNameSpan) userNameSpan.textContent = 'Mi cuenta';

    const userMenuBtn = document.getElementById('user-menu-btn');
    if (userMenuBtn) {
        // Eliminar event listeners previos para evitar duplicados (opcional)
        userMenuBtn.removeEventListener('click', () => {});
        userMenuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'login.html?redirect=' + encodeURIComponent(window.location.pathname);
        });
    }

    // Asegurar que el dropdown esté oculto (por si quedó abierto)
    const userDropdown = document.getElementById('user-dropdown');
    if (userDropdown) userDropdown.style.display = 'none';
    
    // También puedes ocultar el enlace de admin si existiera (por si se quedó de una sesión anterior)
    const adminLink = document.getElementById('admin-link');
    if (adminLink) adminLink.remove();
}
}

// =========================================================
// 4. SINCRO CARRO CON LA NUBE
// =========================================================
async function syncCartWithCloud() {
    if (!currentUser) return;

    const { data: cloudCart, error } = await supabaseClient
        .from('carts')
        .select('*')
        .eq('user_id', currentUser.id);

    if (error) {
        console.error('Error al cargar carrito de la nube:', error);
        return;
    }

    if (cloudCart && cloudCart.length > 0) {
        carrito = cloudCart.map(item => ({
            ...item.product_data,
            cart_id: item.id,
            quantity: item.quantity
        }));
    } else {
        if (carrito.length > 0) {
            await saveCartToCloud();
        }
    }
    localStorage.setItem('lensGroupCarrito', JSON.stringify(carrito));
    actualizarContadorCarrito();
    if (esPaginaCarrito) renderizarPaginaCarrito();
}

async function saveCartToCloud() {
    if (!currentUser) return;

    await supabaseClient.from('carts').delete().eq('user_id', currentUser.id);

    for (const item of carrito) {
        await supabaseClient.from('carts').insert({
            user_id: currentUser.id,
            product_id: item.id,
            product_data: item,
            quantity: item.quantity || 1
        });
    }
}

// =========================================================
// 5. FUNCIONES DE CARRITO Y FAVORITOS
// =========================================================
function agregarAlCarrito(producto, btnElement = null) {
    carrito.push({ ...producto, colorElegido: 'Base', quantity: 1 });
    localStorage.setItem('lensGroupCarrito', JSON.stringify(carrito));
    actualizarContadorCarrito();
    mostrarNotificacion('Añadido al carrito');
    if (currentUser) saveCartToCloud();
    if (esPaginaCarrito) renderizarPaginaCarrito();

    if (btnElement) {
        const originalText = btnElement.innerHTML;
        btnElement.innerHTML = '✓ Añadido';
        btnElement.style.background = '#10b981';
        setTimeout(() => {
            btnElement.innerHTML = originalText;
            btnElement.style.background = '';
        }, 1000);
    }
}

function eliminarDelCarrito(index) {
    carrito.splice(index, 1);
    localStorage.setItem('lensGroupCarrito', JSON.stringify(carrito));
    actualizarContadorCarrito();
    if (currentUser) saveCartToCloud();
    if (esPaginaCarrito) renderizarPaginaCarrito();
}

function toggleFavorito(idProducto) {
    if (favoritos.includes(idProducto)) {
        favoritos = favoritos.filter(id => id !== idProducto);
        mostrarNotificacion('Eliminado de favoritos');
    } else {
        favoritos.push(idProducto);
        mostrarNotificacion('Añadido a favoritos');
    }
    localStorage.setItem('lensGroupFavoritos', JSON.stringify(favoritos));
    actualizarContadorFavoritos();
    if (!esPaginaCarrito) renderizarWeb();
}

// =========================================================
// 6. CARGA DE PRODUCTOS DESDE SUPABASE (CON PAGINACIÓN)
// =========================================================
async function cargarLentesDesdeBD(page = 1, append = false) {
    const start = (page - 1) * ITEMS_PER_PAGE;
    const end = start + ITEMS_PER_PAGE - 1;

    if (!append && contenedorCatalogo) {
        contenedorCatalogo.innerHTML = Array(ITEMS_PER_PAGE).fill('<div class="skeleton-card"></div>').join('');
    } else if (append && contenedorCatalogo) {
        const loadingDiv = document.createElement('div');
        loadingDiv.className = 'loading-more';
        loadingDiv.textContent = 'Cargando...';
        contenedorCatalogo.appendChild(loadingDiv);
    }

    try {
        const { data, error, count } = await supabaseClient
            .from('lentes')
            .select('*', { count: 'exact' })
            .range(start, end)
            .order('created_at', { ascending: false });

        if (error) throw error;

        console.log('Productos cargados desde Supabase:', data); // <-- para depurar

        allProductsCount = count;
        totalPages = Math.ceil(count / ITEMS_PER_PAGE);

        // Transformar datos al formato que usa el frontend
        const productosTransformados = data.map(lente => ({
            id: lente.codigo ? lente.codigo.toString() : null,
            marca: lente.marca || 'Marca',
            modelo: lente.nombre || 'Modelo',
            precio: parseFloat(lente.precio) || 0,
            img: lente.imagen_url || '',
            tag: 'Nuevo',
            categoria: lente.categoria || 'todos',
            forma: lente.forma || 'todas',
            genero: lente.genero || 'unisex',
            descripcion: lente.descripcion || 'Sin descripción disponible.'
        }));

        if (!append) {
            baseDatosProductos = productosTransformados;
        } else {
            baseDatosProductos = [...baseDatosProductos, ...productosTransformados];
        }

        // Precargar imágenes para VTO con CORS
        baseDatosProductos.forEach(prod => {
            if (prod.img && !imagenesVTO[prod.id]) {
                imagenesVTO[prod.id] = new Image();
                imagenesVTO[prod.id].crossOrigin = 'Anonymous';
                imagenesVTO[prod.id].src = prod.img;
            }
        });

        renderizarWeb();
    } catch (error) {
        console.error("Error al cargar productos:", error);
        if (contenedorCatalogo && !append) {
            contenedorCatalogo.innerHTML = `<p style="text-align:center; grid-column:1/-1; color:#ff4d4d;">Error al cargar productos. Verifica tu conexión.</p>`;
        }
    } finally {
        if (append) {
            const loadingDiv = document.querySelector('.loading-more');
            if (loadingDiv) loadingDiv.remove();
        }
    }
}

// =========================================================
// 7. RENDERIZADO DEL CATÁLOGO CON FILTROS AVANZADOS
// =========================================================
function renderizarWeb() {
    if (!contenedorCatalogo) return;

    // Obtener valores de filtros (si no existen, usar valores por defecto)
    const precioMin = parseFloat(document.getElementById('precio-min')?.value || 0);
    const precioMax = parseFloat(document.getElementById('precio-max')?.value || 500);
    const genero = document.getElementById('filtro-genero')?.value || 'todos';
    // material está comentado porque no existe en la BD
    // const material = document.getElementById('filtro-material')?.value || 'todos';
    const orden = document.getElementById('ordenar-por')?.value || 'relevancia';

    let productosFiltrados = baseDatosProductos.filter(producto => {
        const cumpleCategoria = (categoriaActual === 'todos') || (producto.categoria === categoriaActual);
        const cumpleForma = (formaActual === 'todas') || (producto.forma === formaActual);
        const cumpleBusqueda = `${producto.marca} ${producto.modelo}`.toLowerCase().includes(busquedaActual.toLowerCase());
        const cumpleFavorito = mostrarSoloFavoritos ? favoritos.includes(producto.id) : true;
        const cumplePrecio = producto.precio >= precioMin && producto.precio <= precioMax;
        const cumpleGenero = (genero === 'todos') || (producto.genero === genero);
        // const cumpleMaterial = (material === 'todos') || (producto.material === material);
        return cumpleCategoria && cumpleForma && cumpleBusqueda && cumpleFavorito &&
               cumplePrecio && cumpleGenero; // && cumpleMaterial;
    });

    // Ordenar
    if (orden === 'precio-asc') {
        productosFiltrados.sort((a, b) => a.precio - b.precio);
    } else if (orden === 'precio-desc') {
        productosFiltrados.sort((a, b) => b.precio - a.precio);
    } else if (orden === 'novedad') {
        productosFiltrados.sort((a, b) => b.id - a.id);
    }

    contenedorCatalogo.innerHTML = '';

    if (productosFiltrados.length === 0) {
        const mensaje = mostrarSoloFavoritos ? 'No tienes favoritos guardados.' : 'No se encontraron productos.';
        contenedorCatalogo.innerHTML = `<p style="text-align:center; grid-column:1/-1; color:#888; margin:40px;">${mensaje}</p>`;
        return;
    }

    productosFiltrados.forEach(producto => {
        const esFavorito = favoritos.includes(producto.id) ? 'activo' : '';
        const tarjeta = document.createElement('div');
        tarjeta.className = 'producto-card';

        let botonesHTML = '';
        if (producto.categoria === 'accesorio') {
            botonesHTML = `
                <div class="card-actions-bottom" style="margin-top:auto; padding-top:10px;">
                    <button class="btn-detalles" data-id="${producto.id}">Detalles</button>
                    <button class="btn-add-cart-direct" data-id="${producto.id}">${svgCarritoMini} Añadir</button>
                </div>
            `;
        } else {
            botonesHTML = `
                <button class="btn-probar" data-id="${producto.id}">${svgOjo} Probador AR</button>
                <div class="card-actions-bottom">
                    <button class="btn-detalles" data-id="${producto.id}">Detalles</button>
                    <button class="btn-add-cart-direct" data-id="${producto.id}">${svgCarritoMini} Añadir</button>
                </div>
            `;
        }

        tarjeta.innerHTML = `
            <div class="imagen-container">
                <span class="tag">${producto.tag || 'Nuevo'}</span>
                <div class="btn-favorito-card ${esFavorito}" data-id="${producto.id}">${svgCorazon}</div>
                <img src="${producto.img}" alt="${producto.modelo}" class="product-img" loading="lazy" onerror="this.src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='">
            </div>
            <div class="info-producto">
                <p class="marca">${producto.marca}</p>
                <h3>${producto.modelo}</h3>
                <p class="precio">S/ ${producto.precio.toFixed(2)}</p>
                <div class="card-actions">${botonesHTML}</div>
            </div>
        `;
        contenedorCatalogo.appendChild(tarjeta);
    });

    if (currentPage < totalPages && !mostrarSoloFavoritos) {
        const loadMoreBtn = document.createElement('button');
        loadMoreBtn.className = 'btn-load-more';
        loadMoreBtn.textContent = 'Cargar más productos';
        loadMoreBtn.addEventListener('click', () => {
            currentPage++;
            cargarLentesDesdeBD(currentPage, true);
        });
        contenedorCatalogo.appendChild(loadMoreBtn);
    }
}

// =========================================================
// 8. CARRUSEL DE NOVEDADES (hero)
// =========================================================
function initCarousel() {
    if (document.querySelector('.hero-swiper')) {
        new Swiper('.hero-swiper', {
            loop: true,
            autoplay: { delay: 5000 },
            pagination: { el: '.swiper-pagination', clickable: true },
            navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' }
        });
    }
}

// =========================================================
// 9. ZOOM EN IMÁGENES DEL CATÁLOGO
// =========================================================
function initZoom() {
    const zoomModal = document.getElementById('zoom-modal');
    const zoomImg = document.getElementById('zoom-img');
    const closeZoom = document.querySelector('.close-zoom');

    if (!zoomModal) return;

    document.addEventListener('click', (e) => {
        const img = e.target.closest('.product-img');
        if (img) {
            e.preventDefault();
            zoomImg.src = img.src;
            zoomModal.style.display = 'flex';
        }
    });

    closeZoom?.addEventListener('click', () => {
        zoomModal.style.display = 'none';
    });

    zoomModal.addEventListener('click', (e) => {
        if (e.target === zoomModal) zoomModal.style.display = 'none';
    });
}

// =========================================================
// 10. PRODUCTOS RELACIONADOS Y VALORACIONES
// =========================================================
async function mostrarProductosRelacionados(categoria, idActual) {
    const relacionados = baseDatosProductos
        .filter(p => p.categoria === categoria && p.id !== idActual)
        .slice(0, 4);
    const container = document.querySelector('.relacionados-grid');
    if (container) {
        container.innerHTML = relacionados.map(p => `
            <div class="producto-relacionado" data-id="${p.id}">
                <img src="${p.img}" alt="${p.modelo}">
                <p>${p.modelo}</p>
                <p>S/ ${p.precio.toFixed(2)}</p>
            </div>
        `).join('');

        document.querySelectorAll('.producto-relacionado').forEach(el => {
            el.addEventListener('click', () => {
                const id = el.getAttribute('data-id');
                abrirModalDetalles(id);
            });
        });
    }
}

async function cargarReseñas(productoId) {
    const { data: reviews, error } = await supabaseClient
        .from('reviews')
        .select('*, profiles(name)')
        .eq('product_id', productoId)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error cargando reseñas:', error);
        return [];
    }
    return reviews;
}

async function enviarReseña(productoId, rating, comment) {
    if (!currentUser) {
        mostrarNotificacion('Debes iniciar sesión para dejar una reseña.');
        return false;
    }
    const { error } = await supabaseClient.from('reviews').insert({
        product_id: productoId,
        user_id: currentUser.id,
        rating,
        comment
    });
    if (error) {
        mostrarNotificacion('Error al enviar reseña: ' + error.message);
        return false;
    }
    mostrarNotificacion('Reseña enviada correctamente.');
    return true;
}

// =========================================================
// 11. MODAL DE DETALLES
// =========================================================
let productoEnDetalle = null;
async function abrirModalDetalles(idProducto) {
    const modalDetalles = document.getElementById('modal-detalles');
    if (!modalDetalles) return;

    productoEnDetalle = baseDatosProductos.find(p => p.id === idProducto);
    if (!productoEnDetalle) {
        mostrarNotificacion('Producto no encontrado');
        return;
    }

    const reseñas = await cargarReseñas(idProducto);
    const reseñasHTML = reseñas.map(r => `
        <div class="review-item">
            <strong>${r.profiles?.name || 'Anónimo'}</strong> (${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)})
            <p>${r.comment}</p>
            <small>${new Date(r.created_at).toLocaleDateString()}</small>
        </div>
    `).join('');

    const formularioReseña = currentUser ? `
        <div class="review-form">
            <h4>Deja tu reseña</h4>
            <select id="review-rating">
                <option value="5">★★★★★</option>
                <option value="4">★★★★☆</option>
                <option value="3">★★★☆☆</option>
                <option value="2">★★☆☆☆</option>
                <option value="1">★☆☆☆☆</option>
            </select>
            <textarea id="review-comment" placeholder="Escribe tu comentario..."></textarea>
            <button id="submit-review">Enviar reseña</button>
        </div>
    ` : '<p><a href="login.html">Inicia sesión</a> para dejar una reseña.</p>';

    document.getElementById('detalles-img').src = productoEnDetalle.img;
    document.getElementById('detalles-categoria').textContent = productoEnDetalle.categoria === 'accesorio' ? 'Accesorio' : 'Montura';
    document.getElementById('detalles-titulo').textContent = `${productoEnDetalle.marca} ${productoEnDetalle.modelo}`;
    document.getElementById('detalles-precio').textContent = `S/ ${productoEnDetalle.precio.toFixed(2)}`;
    document.getElementById('detalles-descripcion').textContent = productoEnDetalle.descripcion || 'Sin descripción.';
    document.getElementById('reseñas-container').innerHTML = reseñasHTML || '<p>No hay reseñas aún.</p>';
    document.getElementById('formulario-reseña').innerHTML = formularioReseña;

    mostrarProductosRelacionados(productoEnDetalle.categoria, productoEnDetalle.id);

    modalDetalles.style.opacity = '1';
    modalDetalles.style.pointerEvents = 'auto';

    const submitBtn = document.getElementById('submit-review');
    if (submitBtn) {
        submitBtn.onclick = async () => {
            const rating = parseInt(document.getElementById('review-rating').value);
            const comment = document.getElementById('review-comment').value;
            if (await enviarReseña(idProducto, rating, comment)) {
                abrirModalDetalles(idProducto);
            }
        };
    }
}

// =========================================================
// 12. ESPEJO VIRTUAL (VTO) – CÁMARA Y DIBUJO
// =========================================================
const modalVTO = document.getElementById('vto-modal');
const video = document.getElementById('webcam');
const canvas = document.getElementById('overlay');
const ctx = canvas?.getContext('2d');
let streamActual = null;
let deteccionActiva = false;

let faceMesh = null;
if (typeof FaceMesh !== 'undefined') {
    faceMesh = new FaceMesh({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}` });
    faceMesh.setOptions({ maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    faceMesh.onResults((resultados) => {
        if (!canvas || !ctx) return;
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const feedbackDiv = document.getElementById('vto-feedback');
        if (resultados.multiFaceLandmarks && resultados.multiFaceLandmarks.length > 0 && currentProducto) {
            if (feedbackDiv) feedbackDiv.style.display = 'none';

            const puntos = resultados.multiFaceLandmarks[0];
            const ojoIzq = puntos[33], ojoDer = puntos[263];
            const xIzq = ojoIzq.x * canvas.width, yIzq = ojoIzq.y * canvas.height;
            const xDer = ojoDer.x * canvas.width, yDer = ojoDer.y * canvas.height;
            const distancia = Math.hypot(xDer - xIzq, yDer - yIzq);

            const imgObj = imagenesVTO[currentProducto.id];
            if (!imgObj || !imgObj.complete || imgObj.naturalWidth === 0) return;

            const ancho = distancia * 2.05;
            const alto = ancho * (imgObj.height / imgObj.width);
            const centroX = (xIzq + xDer) / 2;
            const centroY = ((yIzq + yDer) / 2) + (alto * 0.05);
            const angulo = Math.atan2(yDer - yIzq, xDer - xIzq);

            lastLensTransform.img = imgObj;
            lastLensTransform.x = centroX;
            lastLensTransform.y = centroY;
            lastLensTransform.width = ancho;
            lastLensTransform.height = alto;
            lastLensTransform.angle = angulo;

            ctx.save();
            ctx.translate(centroX, centroY);
            ctx.rotate(angulo);
            ctx.drawImage(imgObj, -ancho / 2, -alto / 2, ancho, alto);
            ctx.restore();
        } else {
            if (feedbackDiv) feedbackDiv.style.display = 'block';
            lastLensTransform.img = null;
        }
    });
}

async function procesarVideo() {
    if (deteccionActiva && video && video.readyState >= 2 && faceMesh) {
        await faceMesh.send({ image: video });
        requestAnimationFrame(procesarVideo);
    }
}

function abrirModalVTO(idProducto) {
    if (!modalVTO) return;
    currentProducto = baseDatosProductos.find(p => p.id === idProducto);
    if (!currentProducto) {
        mostrarNotificacion('Producto no encontrado para probar.');
        return;
    }
    document.getElementById('vto-modelo-titulo').textContent = currentProducto.marca + ' ' + currentProducto.modelo;
    document.getElementById('vto-modelo-precio').textContent = 'S/ ' + currentProducto.precio.toFixed(2);

    modalVTO.classList.remove('modal-oculto');
    modalVTO.classList.add('modal-activo');

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
        .then(stream => {
            streamActual = stream;
            video.srcObject = stream;
            document.querySelector('.vto-loading').style.display = 'none';
            video.onloadedmetadata = () => {
                video.play();
                deteccionActiva = true;
                procesarVideo();
            };
        })
        .catch(err => alert('Por favor, permite el acceso a la cámara.'));
}

const btnTomarFoto = document.getElementById('btn-tomar-foto');
if (btnTomarFoto) {
    btnTomarFoto.addEventListener('click', () => {
        if (!video || !video.videoWidth || !video.videoHeight) {
            mostrarNotificacion('Espera a que la cámara esté lista.');
            return;
        }

        const snapCanvas = document.createElement('canvas');
        snapCanvas.width = video.videoWidth;
        snapCanvas.height = video.videoHeight;
        const snapCtx = snapCanvas.getContext('2d');

        snapCtx.translate(snapCanvas.width, 0);
        snapCtx.scale(-1, 1);
        snapCtx.drawImage(video, 0, 0, snapCanvas.width, snapCanvas.height);

        if (lastLensTransform.img && lastLensTransform.width > 0) {
            const { img, x, y, width, height, angle } = lastLensTransform;
            const mirroredX = snapCanvas.width - x;
            snapCtx.save();
            snapCtx.translate(mirroredX, y);
            snapCtx.rotate(angle);
            snapCtx.drawImage(img, -width / 2, -height / 2, width, height);
            snapCtx.restore();
        } else {
            mostrarNotificacion('Asegúrate de que el rostro esté visible.');
        }

        const link = document.createElement('a');
        link.download = `LensGroup_${currentProducto?.modelo || 'selfie'}.png`;
        link.href = snapCanvas.toDataURL('image/png');
        link.click();
        mostrarNotificacion('Foto guardada');
    });
}

const btnAddCartVTO = document.getElementById('btn-add-cart');
if (btnAddCartVTO) {
    btnAddCartVTO.onclick = () => {
        if (!currentProducto) return;
        agregarAlCarrito(currentProducto);
    };
}
const btnComprarDirectoVTO = document.querySelector('#vto-modal .btn-comprar');
if (btnComprarDirectoVTO) {
    btnComprarDirectoVTO.addEventListener('click', () => {
        if (!currentProducto) return;
        agregarAlCarrito(currentProducto);
        setTimeout(() => (window.location.href = 'carrito.html'), 500);
    });
}

const btnCerrarVto = document.getElementById('cerrar-modal');
if (btnCerrarVto) {
    btnCerrarVto.addEventListener('click', () => {
        modalVTO.classList.remove('modal-activo');
        modalVTO.classList.add('modal-oculto');
        deteccionActiva = false;
        if (streamActual) streamActual.getTracks().forEach(p => p.stop());
        document.querySelector('.vto-loading').style.display = 'block';
        if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
        lastLensTransform.img = null;
    });
}

// =========================================================
// 13. PÁGINA DE CARRITO (carrito.html)
// =========================================================
function renderizarPaginaCarrito() {
    const contenedorPaginaCarrito = document.getElementById('lista-carrito-pagina');
    const totalPaginaCarrito = document.getElementById('cart-page-total-price');
    const subtotalElement = document.getElementById('cart-page-subtotal');

    if (!contenedorPaginaCarrito || !totalPaginaCarrito) return;

    const contenedorAccesorios = document.getElementById('seccion-accesorios-carrito');
    if (contenedorAccesorios && baseDatosProductos.length > 0) {
        const accesorios = baseDatosProductos.filter(p => p.categoria === 'accesorio');
        contenedorAccesorios.innerHTML = `
            <h3>Completa tu compra</h3>
            <div class="accesorios-grid">
                ${accesorios.map(acc => `
                    <div class="accesorio-item">
                        <img src="${acc.img}" alt="${acc.modelo}">
                        <p>${acc.marca} ${acc.modelo}</p>
                        <p>S/ ${acc.precio.toFixed(2)}</p>
                        <button class="btn-add-cart-direct" data-id="${acc.id}">+ Añadir</button>
                    </div>
                `).join('')}
            </div>
        `;
    }

    contenedorPaginaCarrito.innerHTML = '';
    let total = 0;

    if (carrito.length === 0) {
        contenedorPaginaCarrito.innerHTML = `
            <div class="carrito-vacio">
                <h3>Tu carrito está vacío</h3>
                <p>Parece que aún no has añadido nada.</p>
                <a href="index.html" class="btn-primario">Ver Catálogo</a>
            </div>
        `;
        totalPaginaCarrito.textContent = 'S/ 0.00';
        if (subtotalElement) subtotalElement.textContent = 'S/ 0.00';
        return;
    }

    carrito.forEach((producto, index) => {
        // Normaliza campos para soportar items antiguos guardados en localStorage
        const precio = parseFloat(producto.precio || producto.price || 0);
        const categoria = (producto.categoria || producto.tipo || '').toString().toLowerCase();
        const colorElegido = producto.colorElegido || producto.color || 'Base';
        const marca = producto.marca || producto.brand || '';
        const modelo = producto.modelo || producto.nombre || producto.name || 'Producto';
        const titulo = (marca && modelo) ? `${marca} - ${modelo}` : modelo;

        total += precio;
        const detallesHTML = categoria === 'accesorio'
            ? `<div class="detail-row"><span>Tipo:</span><span>Accesorio</span></div>`
            : `<div class="detail-row"><span>Tipo:</span><span>${categoria === 'sol' ? 'Sol' : 'Oftálmicos'}</span></div>
               <div class="detail-row"><span>Color:</span><span>${colorElegido}</span></div>`;

        contenedorPaginaCarrito.innerHTML += `
            <div class="cart-item-card">
                <button class="btn-remove-page" data-index="${index}">✖</button>
                <img src="${producto.img || producto.image || ''}" alt="${modelo}" class="cart-item-img">
                <div class="cart-item-details">
                    <h3>${titulo}</h3>
                    ${detallesHTML}
                    <div class="cart-item-total-row">
                        <span>Total</span>
                        <span>S/ ${precio.toFixed(2)}</span>
                    </div>
                </div>
            </div>
        `;
    });

    totalPaginaCarrito.textContent = `S/ ${total.toFixed(2)}`;
    if (subtotalElement) subtotalElement.textContent = `S/ ${total.toFixed(2)}`;

    document.querySelectorAll('.btn-remove-page').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = btn.getAttribute('data-index');
            if (index !== null) eliminarDelCarrito(parseInt(index));
        });
    });
}

// =========================================================
// 14. WHATSAPP CON DATOS DEL CLIENTE
// =========================================================
window.procesarPagoWhatsApp = function() {
    if (!carrito.length) {
        mostrarNotificacion('Carrito vacío');
        return;
    }

    const numeroLensGroup = '51958169535';
    let mensaje = "¡Hola Lens Group Trujillo! 👓 Deseo realizar la siguiente compra desde la web:\n\n";
    let total = 0;

    carrito.forEach((prod, index) => {
        const tipo = prod.categoria === 'accesorio' ? '📦 Accesorio' : '🕶️ Montura';
        mensaje += `${index + 1}. ${tipo}: ${prod.marca} ${prod.modelo}\n`;
        if (prod.colorElegido && prod.categoria !== 'accesorio') mensaje += `   Color: ${prod.colorElegido}\n`;
        mensaje += `   Precio: S/ ${prod.precio.toFixed(2)}\n\n`;
        total += prod.precio;
    });

    mensaje += `*TOTAL A PAGAR: S/ ${total.toFixed(2)}*\n\n`;
    mensaje += "Por favor, indíquenme los métodos de pago (Yape/Plin/Transferencia) para confirmar mi pedido. ¡Gracias!";

    const url = `https://wa.me/${numeroLensGroup}?text=${encodeURIComponent(mensaje)}`;
    window.open(url, '_blank');
};

// =========================================================
// 15. PWA – REGISTRAR SERVICE WORKER (OPCIONAL)
// =========================================================
if ('serviceWorker' in navigator) {
    const isSecureHttp = window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isSecureHttp) {
        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('Service Worker registrado', reg))
            .catch(err => console.error('Error al registrar SW:', err));
    } else {
        console.info('Service Worker omitido: requiere http/https o localhost.');
    }
}

// =========================================================
// 16. INICIALIZACIÓN DE LA APLICACIÓN
// =========================================================
function actualizarRangoPrecio() {
    const min = document.getElementById('precio-min')?.value || 0;
    const max = document.getElementById('precio-max')?.value || 500;
    const span = document.getElementById('precio-rango');
    if (span) {
        span.textContent = `S/ ${min} - S/ ${max}`;
    }
}
async function init() {
    await loadUser();

    if (!esPaginaCarrito) {
        await cargarLentesDesdeBD(1, false);
    } else {
        await cargarLentesDesdeBD(1, false);
        renderizarPaginaCarrito();
    }

    initCarousel();
    initZoom();

    const btnBuscarMenu = document.getElementById('btn-buscar');
    const megaMenu = document.getElementById('mega-menu');
    const inputBuscador = document.getElementById('input-buscador');
    const btnIrBuscar = document.getElementById('btn-ir-buscar');

    if (btnBuscarMenu && megaMenu) {
        btnBuscarMenu.addEventListener('click', (e) => {
            e.preventDefault();
            megaMenu.classList.toggle('mega-menu-oculto');
            megaMenu.classList.toggle('mega-menu-activo');
            if (megaMenu.classList.contains('mega-menu-activo')) inputBuscador?.focus();
        });
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#mega-menu') && !e.target.closest('#btn-buscar')) {
                megaMenu.classList.add('mega-menu-oculto');
                megaMenu.classList.remove('mega-menu-activo');
            }
        });
    }

    if (inputBuscador) {
        inputBuscador.addEventListener('input', (e) => {
            busquedaActual = e.target.value;
            if (!esPaginaCarrito) renderizarWeb();
        });
    }
    if (btnIrBuscar && inputBuscador) {
        btnIrBuscar.addEventListener('click', () => {
            busquedaActual = inputBuscador.value;
            if (!esPaginaCarrito) renderizarWeb();
            megaMenu.classList.add('mega-menu-oculto');
            megaMenu.classList.remove('mega-menu-activo');
        });
    }

    const botonesFiltroCat = document.querySelectorAll('.btn-filtro-cat');
    const selectFiltroForma = document.getElementById('filtro-forma');
    const precioMin = document.getElementById('precio-min');
    const precioMax = document.getElementById('precio-max');
    const filtroGenero = document.getElementById('filtro-genero');
    const filtroMaterial = document.getElementById('filtro-material');
    const ordenarPor = document.getElementById('ordenar-por');

    function handleFilterChange() {
    actualizarRangoPrecio();
    renderizarWeb();
}

// Evento input para actualizar el texto mientras se desliza
if (precioMin) precioMin.addEventListener('input', actualizarRangoPrecio);
if (precioMax) precioMax.addEventListener('input', actualizarRangoPrecio);

// Evento change para aplicar el filtro y renderizar (además del input)
if (precioMin) precioMin.addEventListener('change', handleFilterChange);
if (precioMax) precioMax.addEventListener('change', handleFilterChange);

// Los selects solo necesitan change
if (filtroGenero) filtroGenero.addEventListener('change', renderizarWeb);
if (ordenarPor) ordenarPor.addEventListener('change', renderizarWeb);

    if (botonesFiltroCat.length) {
        botonesFiltroCat.forEach(btn => {
            btn.addEventListener('click', (e) => {
                botonesFiltroCat.forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                categoriaActual = e.target.getAttribute('data-filtro');
                renderizarWeb();
            });
        });
    }
    if (selectFiltroForma) {
        selectFiltroForma.addEventListener('change', (e) => {
            formaActual = e.target.value;
            renderizarWeb();
        });
    }
    const filtrosCambio = [precioMin, precioMax, filtroGenero, ordenarPor]; // material comentado
    filtrosCambio.forEach(f => {
        if (f) f.addEventListener('change', () => renderizarWeb());
    });
   
// Filtros de género desde el header
const generoNavLinks = document.querySelectorAll('.nav-links-texto a[data-genero]');
generoNavLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const genero = link.getAttribute('data-genero');
        const generoSelect = document.getElementById('filtro-genero');
        if (generoSelect) {
            generoSelect.value = genero;
            // Disparar evento change para aplicar el filtro
            generoSelect.dispatchEvent(new Event('change'));
        }
        // Actualizar estilo activo
        generoNavLinks.forEach(l => l.classList.remove('active'));
        link.classList.add('active');
    });
});
    document.body.addEventListener('click', (e) => {
        const btnCorazon = e.target.closest('.btn-favorito-card');
        if (btnCorazon) {
            const id = btnCorazon.getAttribute('data-id');
            toggleFavorito(id);
        }
        const btnAddDirect = e.target.closest('.btn-add-cart-direct');
        if (btnAddDirect) {
            const id = btnAddDirect.getAttribute('data-id');
            const prod = baseDatosProductos.find(p => p.id === id);
            if (prod) agregarAlCarrito(prod, btnAddDirect);
        }
        const btnProbar = e.target.closest('.btn-probar');
        if (btnProbar) {
            const id = btnProbar.getAttribute('data-id');
            abrirModalVTO(id);
        }
        const btnDetalles = e.target.closest('.btn-detalles');
        if (btnDetalles) {
            const id = btnDetalles.getAttribute('data-id');
            abrirModalDetalles(id);
        }
    });

    const modalDetalles = document.getElementById('modal-detalles');
    const cerrarDetalles = document.getElementById('cerrar-detalles');
    if (cerrarDetalles) {
        cerrarDetalles.addEventListener('click', () => {
            modalDetalles.style.opacity = '0';
            modalDetalles.style.pointerEvents = 'none';
        });
    }
    if (modalDetalles) {
        modalDetalles.addEventListener('click', (e) => {
            if (e.target === modalDetalles) {
                modalDetalles.style.opacity = '0';
                modalDetalles.style.pointerEvents = 'none';
            }
        });
    }

    const btnDetallesComprar = document.getElementById('btn-detalles-comprar');
    if (btnDetallesComprar) {
        btnDetallesComprar.addEventListener('click', () => {
            if (productoEnDetalle) {
                agregarAlCarrito(productoEnDetalle);
                modalDetalles.style.opacity = '0';
                modalDetalles.style.pointerEvents = 'none';
            }
        });
    }

    const btnProcesarCompra = document.getElementById('btn-procesar-compra');
    if (btnProcesarCompra) {
        btnProcesarCompra.addEventListener('click', procesarPagoWhatsApp);
    }
}

init();