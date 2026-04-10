require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
require("reflect-metadata");
const { ChatGroq } = require("@langchain/groq");
const { SqlDatabase } = require("langchain/sql_db");
const { DataSource } = require("typeorm");
const { QuerySqlTool } = require("langchain/tools/sql");
const readline = require("readline");

// 1. CONFIGURACIÓN DE CONEXIÓN (Usando DATABASE_URL del .env)
const datasource = new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL || "postgresql://postgres.ukbixfccfqnwftufpyuz:holamundo123456@aws-0-us-west-2.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false },
  prepare: false, // Importante para el Pooler de Supabase
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function inicializarChatbot() {
  try {
    console.log("Conectando a la base de datos de Lens Trujillo...");
    await datasource.initialize();
    console.log("¡Conexión exitosa!");

    const db = await SqlDatabase.fromDataSourceParams({
      appDataSource: datasource,
    });

    const llm = new ChatGroq({
      apiKey: process.env.GROQ_API_KEY,
      modelName: "llama-3.3-70b-versatile",
      temperature: 0,
    });

    const querySqlTool = new QuerySqlTool(db);

    console.log("\n--- CHATBOT DE VENTAS LENS TRUJILLO ACTIVO ---");
    console.log("Bot: ¡Hola! Soy tu asistente de ventas en Lens Trujillo. ¿En qué puedo ayudarte?");
    console.log("(Escribe 'salir' para terminar)\n");

    let historialConversacion = [];

    const chatLoop = () => {
      rl.question("Tú: ", async (input) => {
        const inputLower = input.toLowerCase();

        if (inputLower === "salir") {
          console.log("Bot: ¡Hasta luego! Vuelve pronto a Lens Trujillo. 😊");
          await datasource.destroy();
          rl.close();
          return;
        }

        // 1. FLUJO DE AGENTE DE VENTAS (WHATSAPP)
        if (inputLower.includes("agente") || inputLower.includes("quiero un agente")) {
          console.log(`Bot: Excelente decisión, amigo. He preparado el enlace para que puedas comunicarte directamente con nuestro asesor especializado en WhatsApp. Él te ayudará con tu compra, cotizaciones detalladas o cualquier duda adicional.

📱 CONECTAR CON AGENTE
https://wa.me/51920880918

Si deseas, al abrir WhatsApp puedes escribir: Hola, vengo del chatbot de Lens Group.\n`);
          chatLoop();
          return;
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
${historialConversacion.map(h => `${h.role}: ${h.content}`).join("\n")}

PREGUNTA ACTUAL: ${input}

SQL:`;

          const sqlResponse = await llm.invoke(sqlGenerationPrompt);
          let sqlQuery = sqlResponse.content.trim().replace(/```sql|```/g, "").replace(/;$/, "");
          
          // Limpiar prefijos comunes que la IA a veces añade
          if (sqlQuery.toUpperCase().includes("SELECT")) {
            const index = sqlQuery.toUpperCase().indexOf("SELECT");
            sqlQuery = sqlQuery.substring(index);
          }

          // 2. EJECUCIÓN EN DB
          let dbData;
          try {
            dbData = await querySqlTool.invoke(sqlQuery);
          } catch (e) {
            dbData = "No se encontraron resultados específicos.";
          }

          // 3. RESPUESTA FINAL AMIGABLE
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
${historialConversacion.map(h => `${h.role}: ${h.content}`).join("\n")}

PREGUNTA DEL CLIENTE: ${input}

Respuesta del vendedor (en español):`;

          const finalResponse = await llm.invoke(finalResponsePrompt);
          const botResponse = finalResponse.content;

          console.log(`Bot: ${botResponse}\n`);

          // Actualizar memoria
          historialConversacion.push({ role: "Usuario", content: input });
          historialConversacion.push({ role: "Bot", content: botResponse });
          if (historialConversacion.length > 8) historialConversacion.shift();

        } catch (error) {
          console.log("Bot: ¡Uy amigo! Me distraje un momento. ¿Podrías repetirme tu consulta? 😊\n");
        }

        chatLoop();
      });
    };

    chatLoop();

  } catch (error) {
    console.error("\nError crítico al iniciar:", error.message);
  }
}

inicializarChatbot();
