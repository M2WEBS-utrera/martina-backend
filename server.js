require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// --- 1. CONEXIÓN A LA BASE DE DATOS MONGODB ---
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('✅ Conectado a MongoDB Atlas'))
    .catch(err => console.error('❌ Error conectando a MongoDB:', err));

// --- 2. MODELOS DE LA BASE DE DATOS ---
const Plato = mongoose.model('Plato', new mongoose.Schema({
    nombre: String, descripcion: String, precio: Number, imagen: String
}));

const Reserva = mongoose.model('Reserva', new mongoose.Schema({
    nombre: String, telefono: String, personas: Number, fecha: String, turno: String, alergias: String
}));

const Bloqueo = mongoose.model('Bloqueo', new mongoose.Schema({
    fecha: String, turno: String
}));

const MAX_MESAS = 15;

// --- INICIALIZAR DATOS SI ESTÁ VACÍA ---
setTimeout(async () => {
    const count = await Plato.countDocuments();
    if (count === 0) {
        await Plato.insertMany([
            { nombre: "Ceviche Carretillero", descripcion: "Pesca del día, leche de tigre al ají limo, chicharrón, choclo y canchita.", precio: 19.50, imagen: "https://images.unsplash.com/photo-1599084942896-67b1bfb9e4a3?q=80&w=500" },
            { nombre: "Lomo Saltado de Autor", descripcion: "Lomo fino flameado al wok con pisco, cebolla morada y papas nativas.", precio: 24.00, imagen: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?q=80&w=500" },
            { nombre: "Suspiro a la Limeña", descripcion: "Manjar blanco coronado con merengue al oporto y canela.", precio: 8.50, imagen: "https://images.unsplash.com/photo-1551024601-bec78aea704b?q=80&w=500" }
        ]);
        console.log("🍽️ Menú inicial de Martina creado en la Base de Datos.");
    }
}, 2000);

// --- 3. MIDDLEWARE DE SEGURIDAD (TOKEN JWT) ---
function verificarToken(req, res, next) {
    const token = req.headers['authorization'];
    if (!token) return res.status(403).json({ error: true, mensaje: "No autorizado." });
    
    jwt.verify(token.split(" ")[1], process.env.JWT_SECRET, (err, decoded) => {
        if (err) return res.status(403).json({ error: true, mensaje: "Sesión caducada." });
        next();
    });
}

// --- 4. ENDPOINTS PÚBLICOS ---
app.post('/api/login', (req, res) => {
    const { password } = req.body;
    if (password === process.env.ADMIN_PASSWORD) {
        const token = jwt.sign({ rol: "gerente" }, process.env.JWT_SECRET, { expiresIn: '8h' });
        res.json({ error: false, token });
    } else {
        res.status(401).json({ error: true, mensaje: "Contraseña incorrecta." });
    }
});

app.get('/api/carta', async (req, res) => res.json(await Plato.find()));

app.post('/api/reservas', async (req, res) => {
    const { nombre, telefono, personas, fecha, turno, alergias } = req.body;

    const bloqueado = await Bloqueo.findOne({ fecha, turno: { $in: [turno, "Todos"] } });
    if (bloqueado) return res.status(400).json({ error: true, mensaje: "Turno no disponible." });

    const reservasTurno = await Reserva.countDocuments({ fecha, turno });
    if (reservasTurno >= MAX_MESAS) return res.status(400).json({ error: true, mensaje: "Turno completo." });

    await new Reserva({ nombre, telefono, personas, fecha, turno, alergias }).save();
    res.json({ error: false, mensaje: `Reserva confirmada: ${fecha} a las ${turno}` });
});

// --- 5. ENDPOINTS PROTEGIDOS (GERENTE) ---
app.post('/api/carta/actualizar', verificarToken, async (req, res) => {
    await Plato.findByIdAndUpdate(req.body.id, { precio: req.body.nuevoPrecio });
    res.json({ error: false, mensaje: "Precio actualizado.", carta: await Plato.find() });
});

app.post('/api/carta/nuevo', verificarToken, async (req, res) => {
    await new Plato(req.body).save();
    res.json({ error: false, mensaje: "Plato añadido.", carta: await Plato.find() });
});

app.delete('/api/carta/:id', verificarToken, async (req, res) => {
    await Plato.findByIdAndDelete(req.params.id);
    res.json({ error: false, mensaje: "Plato eliminado.", carta: await Plato.find() });
});

app.post('/api/reservas/bloquear', verificarToken, async (req, res) => {
    await new Bloqueo({ fecha: req.body.fecha, turno: req.body.turno }).save();
    res.json({ error: false, mensaje: `Turno ${req.body.turno} bloqueado.` });
});

app.get('/api/reservas/lista', verificarToken, async (req, res) => {
    res.json(await Reserva.find());
});

app.listen(process.env.PORT || 3000, () => console.log(`🚀 Servidor en puerto ${process.env.PORT || 3000}`));