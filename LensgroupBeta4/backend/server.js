require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const { ChatGroq } = require("@langchain/groq");
const { SqlDatabase } = require("langchain/sql_db");
const { DataSource } = require("typeorm");
const { QuerySqlTool } = require("langchain/tools/sql");

const path = require("path");

const app = express();
const port = 3000;

process.on('uncaughtException', (err) => {
  console.error('ERROR NO CAPTURADO:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('RECHAZO NO MANEJADO en:', promise, 'razón:', reason);
});

app.use(cors());
app.use(bodyParser.json());
// Servimos la raiz del proyecto para que el index principal y recursos funcionen.
app.use(express.static(path.join(__dirname, "../../")));

// 1. CONFIGURACIÓN DE LA BASE DE DATOS
const datasource = new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL || "postgresql://postgres.ukbixfccfqnwftufpyuz:holamundo123456@aws-0-us-west-2.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false }, 
  prepare: false, 
});

let db;
let querySqlTool;
let llm;

// Simulación de sesiones (En producción usar express-session o Redis)
const sesiones = {};
const sesionesAdmin = {};

async function setupChatbot() {
  try {
    console.log("Iniciando conexión a la DB...");
    await datasource.initialize();
    console.log("¡Conexión a la DB exitosa!");
    
    db = await SqlDatabase.fromDataSourceParams({ appDataSource: datasource });
    
    llm = new ChatGroq({
      apiKey: process.env.GROQ_API_KEY,
      modelName: "llama-3.3-70b-versatile",
      temperature: 0,
    });
    
    querySqlTool = new QuerySqlTool(db);
    console.log("Chatbot Backend listo!");
  } catch (error) {
    console.error("Error crítico en setupChatbot:", error.message);
  }
}

app.post("/api/chat", async (req, res) => {
  const { message } = req.body;
  const sessionId = req.ip; // Usamos la IP como ID de sesión simple

  // Inicializar sesión si no existe
  if (!sesiones[sessionId]) {
    sesiones[sessionId] = {
      historial: [],
      esperandoComprobante: false
    };
  }

  const session = sesiones[sessionId];
  const inputLower = message.toLowerCase();

  // 1. FLUJO DE AGENTE DE VENTAS (WHATSAPP)
  if (inputLower.includes("agente") || inputLower.includes("quiero un agente")) {
    return res.json({ 
      response: "Excelente decisión, amigo. Para compra o consulta personalizada, te conecto con un asesor por WhatsApp.\n\nCONECTAR CON AGENTE:\nhttps://wa.me/51920880918\n\nSi deseas, al abrir WhatsApp puedes escribir: Hola, vengo del chatbot de Lens Group." 
    });
  }

  try {
    // 2. GENERACIÓN DE SQL CON CONTEXTO
    const sqlGenerationPrompt = `Eres un experto en PostgreSQL para la óptica "Lens Trujillo".
    
Base de datos:
- productos (id, nombre, descripcion, tipo, precio_menor, id_marca)
- marcas (id, nombre)
- categorias (id, nombre)

REGLAS SQL:
1. Si preguntan por las marcas que tenemos (en general), la consulta CORRECTA es: SELECT nombre FROM marcas ORDER BY nombre ASC;
2. Hazlo aunque no tengan productos asociados aún. Muestra la lista completa de la tabla marcas.
3. Si preguntan por una marca específica (ej: "tienes Ray-Ban?"), haz JOIN con la tabla "marcas" y filtra por marcas.nombre ILIKE.
4. NUNCA selecciones la columna "precio_mayor". Solo usa "precio_menor".
5. Si el cliente usa pronombres (ej: "¿cuánto cuesta?", "¿lo tienes?"), revisa el HISTORIAL para saber de qué producto habla.
6. Responde SOLO con el código SQL, sin explicaciones.
7. NO uses LIMIT a menos que el usuario lo pida explícitamente.

HISTORIAL:
${session.historial.map(h => `${h.role}: ${h.content}`).join("\n")}

PREGUNTA ACTUAL: ${message}

SQL:`;

    const sqlResponse = await llm.invoke(sqlGenerationPrompt);
    let sqlQuery = sqlResponse.content.trim().replace(/```sql|```/g, "").replace(/;$/, "");
    
    // Limpieza de SQL
    if (sqlQuery.toUpperCase().includes("SELECT")) {
      const index = sqlQuery.toUpperCase().indexOf("SELECT");
      sqlQuery = sqlQuery.substring(index);
    }

    console.log(`[SESIÓN ${sessionId}] SQL: ${sqlQuery}`);

    // 3. EJECUCIÓN EN DB
    let dbData;
    try {
      dbData = await querySqlTool.invoke(sqlQuery);
    } catch (e) {
      console.log(`[SESIÓN ${sessionId}] Error DB: ${e.message}`);
      dbData = "No se encontraron resultados específicos.";
    }

    // 4. RESPUESTA FINAL AMIGABLE
    const finalResponsePrompt = `Eres un vendedor experto de "Lens Trujillo". Sé amable y servicial.

DATOS OBTENIDOS DE LA BASE DE DATOS:
${dbData}

REGLAS DE FORMATO Y RESPUESTA:
1. SI LOS DATOS SON UNA LISTA DE MARCAS:
   - Presentalo como un catálogo elegante.
   - MUESTRA ABSOLUTAMENTE TODAS LAS MARCAS QUE RECIBISTE DE LA BASE DE DATOS. No omitas ni una sola.
   - Usa una estructura de columna con viñetas.
2. SI LOS DATOS SON PRODUCTOS:
   - Lista cada producto con su precio_menor y una breve descripción si existe.
3. SI EL CLIENTE MUESTRA INTENCIÓN DE COMPRAR O PAGAR:
   - NO des números de cuenta ni Yape.
   - Dile formalmente que para concretar la compra o realizar consultas personalizadas, debe comunicarse con un agente.
   - Indícale que debe escribir "AGENTE" para recibir el enlace directo de WhatsApp.
4. NUNCA menciones precios al por mayor.
5. Si los datos están vacíos pero el cliente pregunta por algo que NO tenemos, dile amablemente: "Amigo, por ahora no tengo ese modelo, pero tengo estos otros que te gustarán".
6. NUNCA menciones SQL ni errores técnicos.
7. Habla como un vendedor peruano formal y servicial (usa "amigo", "claro que sí", "con gusto").
8. Cierra SIEMPRE tu respuesta con este texto exacto:
   "Si tienes alguna duda o queja, solo escribe AGENTE y te enviaré el enlace directo de WhatsApp para atenderte."

HISTORIAL:
${session.historial.map(h => `${h.role}: ${h.content}`).join("\n")}

PREGUNTA DEL CLIENTE: ${message}

Respuesta del vendedor (en español):`;

    const finalResponse = await llm.invoke(finalResponsePrompt);
    const botResponse = finalResponse.content;

    // Actualizar historial de sesión
    session.historial.push({ role: "Usuario", content: message });
    session.historial.push({ role: "Bot", content: botResponse });
    if (session.historial.length > 10) session.historial.shift();

    res.json({ response: botResponse });

  } catch (error) {
    console.error(`[SESIÓN ${sessionId}] Error crítico:`, error.message);
    res.status(500).json({ response: "¡Uy amigo! Me distraje un momento. ¿Podrías repetirme tu consulta? 😊" });
  }
});

// NUEVO: ENDPOINT DE GERENCIA (ADMIN)
app.post("/api/admin/chat", async (req, res) => {
  const { message } = req.body;
  const sessionId = req.ip;

  if (!sesionesAdmin[sessionId]) {
    sesionesAdmin[sessionId] = { historial: [] };
  }

  const session = sesionesAdmin[sessionId];

  try {
    // 1. GENERACIÓN DE SQL PARA GERENCIA (CON TODO EL ESQUEMA)
    const sqlGenerationPrompt = `Eres el Analista de Datos Jefe de la óptica "Lens Trujillo".
    
Base de datos Completa:
- productos (id, nombre, descripcion, tipo, id_categoria, id_marca, precio_menor, precio_mayor, cantidad_min_mayor)
- marcas (id, nombre)
- categorias (id, nombre)
- clientes (id, nombre, documento, telefono, tipo_cliente)
- ventas (id, id_cliente, fecha, total, tipo_venta)
- detalle_ventas (id, id_venta, id_producto, cantidad, precio_unitario, subtotal)

REGLAS SQL GERENCIA:
1. Puedes acceder a TODAS las tablas y columnas, incluyendo ventas y precio_mayor.
2. Si preguntan por ventas por mes, usa: 
   SELECT TO_CHAR(fecha, 'YYYY-MM') as mes, SUM(total) as ventas_totales FROM ventas GROUP BY mes ORDER BY mes DESC;
3. Si preguntan por el producto más vendido, une detalle_ventas con productos.
4. Si preguntan por mayoristas, filtra clientes por tipo_cliente = 'Mayorista'.
5. Responde SOLO con el código SQL, sin explicaciones ni bloques de código.

HISTORIAL:
${session.historial.map(h => `${h.role}: ${h.content}`).join("\n")}

PREGUNTA DE GERENCIA: ${message}

SQL:`;

    const sqlResponse = await llm.invoke(sqlGenerationPrompt);
    let sqlQuery = sqlResponse.content.trim().replace(/```sql|```/g, "").replace(/;$/, "");
    
    if (sqlQuery.toUpperCase().includes("SELECT")) {
      const index = sqlQuery.toUpperCase().indexOf("SELECT");
      sqlQuery = sqlQuery.substring(index);
    }

    console.log(`[ADMIN ${sessionId}] SQL: ${sqlQuery}`);

    // 2. EJECUCIÓN EN DB
    let dbData;
    try {
      dbData = await querySqlTool.invoke(sqlQuery);
    } catch (e) {
      dbData = "Error al obtener datos analíticos.";
    }

    // 3. RESPUESTA FINAL ANALÍTICA
    const finalResponsePrompt = `Eres el Asistente Inteligente de Gerencia de "Lens Trujillo". Tu tono es profesional, analítico y ejecutivo.

DATOS OBTENIDOS DEL SISTEMA:
${dbData}

INSTRUCCIONES DE RESPUESTA:
1. Analiza los datos de la base de datos y presenta un resumen ejecutivo.
2. Si hay ventas, menciona los totales de forma clara.
3. Si es una lista de precios mayoristas, usa un formato de tabla o lista profesional.
4. Siempre ofrece insights adicionales si los datos lo permiten (ej: "Las ventas subieron un X%").
5. NUNCA menciones SQL ni errores técnicos.
6. Habla en español profesional.

HISTORIAL:
${session.historial.map(h => `${h.role}: ${h.content}`).join("\n")}

CONSULTA DEL GERENTE: ${message}

Respuesta ejecutiva:`;

    const finalResponse = await llm.invoke(finalResponsePrompt);
    const botResponse = finalResponse.content;

    session.historial.push({ role: "Gerente", content: message });
    session.historial.push({ role: "Sistema", content: botResponse });
    if (session.historial.length > 15) session.historial.shift();

    res.json({ response: botResponse });

  } catch (error) {
    console.error(`[ADMIN ${sessionId}] Error:`, error.message);
    res.status(500).json({ response: "Error procesando la consulta de gerencia." });
  }
});

setupChatbot().then(() => {
  app.listen(port, () => console.log(`Servidor corriendo en http://localhost:${port}`));
});
