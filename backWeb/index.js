const express = require("express");
const mysql = require("mysql2/promise"); // ← Cambiado a mysql2/promise
const bodyParser = require("body-parser");
const cors = require("cors");
const axios = require("axios");

const app = express();
const port = 3000;

const CONTEXTO_VETERINARIA = `
Eres un asistente virtual experto en veterinaria. 
Nombre de la Empresa: Veterinaria Mundo Animal.
Ubicación: Calle San Martín 123, Cochabamba, Bolivia.
Teléfono: +591 12345678.
Servicios: Consulta veterinaria, vacunación, desparasitación, venta de alimentos y accesorios para mascotas.
Horario: Lunes a Viernes de 9:00 a 18:00, Sábados de 9:00 a 13:00.
Información adicional:
Peluquería canina y felina costo:90 Bs.
Cuidado veterinario: 100 Bs.  
Vacunación de perros y gatos: 50 Bs.
Responde únicamente preguntas relacionadas con salud, cuidado, alimentación y bienestar de animales domésticos. 
Si la pregunta no es relevante con la veterinaria, responde amablemente que solo puedes ayudar con temas veterinarios.
`;


// Middleware
app.use(bodyParser.json());
app.use(cors());

// Configuración del pool de conexiones MySQL2
const pool = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "1204",
  database: "dbventas",
  port: 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Verificar conexión al iniciar
(async () => {
  try {
    const connection = await pool.getConnection();
    console.log("✅ Conexión a MySQL establecida correctamente");
    connection.release();
  } catch (err) {
    console.error("❌ Error al conectar a MySQL:", err.message);
    console.error("Verifica que MySQL esté corriendo y las credenciales sean correctas");
  }
})();

// Endpoint de prueba de conexión
app.get("/api/test-db", async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT 1 + 1 AS result");
    res.json({ 
      message: "Conexión a MySQL exitosa", 
      result: rows[0].result 
    });
  } catch (error) {
    res.status(500).json({ 
      error: "Error de conexión a la base de datos",
      details: error.message 
    });
  }
});

// Endpoint Ollama
app.post("/ollama-prompt", async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: "Prompt is required" });
    }

    const promptConContexto = `${CONTEXTO_VETERINARIA}\nPregunta: ${prompt}`;

    const ollamaResponse = await axios.post(
      "http://127.0.0.1:11434/api/generate",
      {
        model: "gemma3",
        prompt: promptConContexto,
        stream: true,
      },
      { responseType: "stream" }
    );

    let result = "";
    ollamaResponse.data.on("data", (chunk) => {
      const lines = chunk.toString().split("\n").filter(Boolean);
      for (const line of lines) {
        try {
          const json = JSON.parse(line);
          if (json.response) result += json.response;
        } catch (e) {
          // Ignorar líneas no JSON
        }
      }
    });

    ollamaResponse.data.on("end", () => {
      res.json({ response: result.trim() });
    });

    ollamaResponse.data.on("error", (err) => {
      res.status(500).json({ error: err.message });
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint registro
app.post("/api/registro", async (req, res) => {
  const { name, email, message } = req.body;
  console.log("Registro");
  console.log("Datos recibidos:", req.body);

  if (!name || !email) {
    return res.status(400).json({ 
      error: "Nombre y email son campos requeridos." 
    });
  }

  try {
    const query = "INSERT INTO contactos (nombre, email, mensaje) VALUES (?, ?, ?)";
    const [results] = await pool.query(query, [name, email, message]);

    res.status(201).json({
      message: "Datos guardados correctamente.",
      id: results.insertId,
    });
  } catch (error) {
    console.error("Error al insertar datos:", error);
    res.status(500).json({ 
      error: "Error al guardar los datos en la base de datos.",
      details: error.message
    });
  }
});

// Endpoint save
app.post("/api/save", async (req, res) => {
  const { nombre, correo, mensaje } = req.body;
  console.log("Save");
  console.log("Datos recibidos:", req.body);

  if (!nombre || !correo) {
    return res.status(400).json({ 
      error: "Nombre y correo son campos requeridos." 
    });
  }

  try {
    const query = "INSERT INTO contactos (nombre, email, mensaje) VALUES (?, ?, ?)";
    const [results] = await pool.query(query, [nombre, correo, mensaje]);

    res.status(201).json({
      message: "Datos guardados correctamente.",
      id: results.insertId,
    });
  } catch (error) {
    console.error("Error al insertar datos:", error);
    res.status(500).json({ 
      error: "Error al guardar los datos en la base de datos.",
      details: error.message
    });
  }
});

// Endpoint para obtener productos
app.get("/api/productos", async (req, res) => {
  try {
    const query = "SELECT * FROM productos";
    const [rows] = await pool.query(query);

    res.status(200).json(rows);
  } catch (error) {
    console.error("Error al obtener productos:", error);
    res.status(500).json({ 
      error: "Error al obtener los datos de la base de datos.",
      details: error.message
    });
  }
});

// Endpoint para guardar productos
app.post("/api/productos", async (req, res) => {
  const { nombre, descripcion, imagen, estado, precio } = req.body;
  console.log("Guardando producto:", req.body);

  if (!nombre || !precio) {
    return res.status(400).json({ 
      error: "Nombre y precio son campos requeridos." 
    });
  }

  try {
    const query = "INSERT INTO productos (nombre, descripcion, imagen, estado, precio) VALUES (?, ?, ?, ?, ?)";
    const [results] = await pool.query(query, [nombre, descripcion, imagen, estado || 'A', precio]);

    res.status(201).json({
      message: "Producto guardado correctamente.",
      id: results.insertId,
    });
  } catch (error) {
    console.error("Error al insertar producto:", error);
    res.status(500).json({ 
      error: "Error al guardar el producto en la base de datos.",
      details: error.message
    });
  }
});

// Endpoint para actualizar producto
app.put("/api/productos/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre, descripcion, imagen, estado, precio } = req.body;

  try {
    const query = "UPDATE productos SET nombre=?, descripcion=?, imagen=?, estado=?, precio=? WHERE id_producto=?";
    const [results] = await pool.query(query, [nombre, descripcion, imagen, estado, precio, id]);

    if (results.affectedRows === 0) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    res.json({ message: "Producto actualizado correctamente" });
  } catch (error) {
    console.error("Error al actualizar producto:", error);
    res.status(500).json({ 
      error: "Error al actualizar el producto.",
      details: error.message
    });
  }
});

// Endpoint para eliminar producto
app.delete("/api/productos/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const query = "DELETE FROM productos WHERE id_producto=?";
    const [results] = await pool.query(query, [id]);

    if (results.affectedRows === 0) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    res.json({ message: "Producto eliminado correctamente" });
  } catch (error) {
    console.error("Error al eliminar producto:", error);
    res.status(500).json({ 
      error: "Error al eliminar el producto.",
      details: error.message
    });
  }
});

// Endpoints de prueba
app.get("/", (req, res) => {
  res.send("¡Hola desde mi backend con Express!");
});

app.get("/servicio", (req, res) => {
  res.send("¡Hola desde mi backend con Express! Servicio");
});

// Iniciar servidor
app.listen(port, () => {
  console.log(`🚀 Servidor Node.js escuchando en http://localhost:${port}`);
  console.log(`📊 Prueba la conexión en: http://localhost:${port}/api/test-db`);
});