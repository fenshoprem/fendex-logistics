
/**
 * FENDEX LOGISTICS - CORE IDENTITY SERVICE
 * Environment: Google Cloud Run
 * Database: Firestore (Native)
 */

const express = require('express');
const admin = require('firebase-admin');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
require('dotenv').config();

// --- INITIALIZATION ---
const app = express();

// CRITICAL FOR CLOUD RUN CUSTOM DOMAINS
// Trust the Google Load Balancer to forward protocol headers (X-Forwarded-Proto)
// This enables 'secure: true' cookies to work behind the SSL termination.
app.set('trust proxy', 1);

// Security Headers
app.use(helmet());

// Body & Cookie Parsing
app.use(express.json());
app.use(cookieParser());

// CORS Configuration (Strict Production)
app.use(cors({
  origin: [
    'https://app.fendexlog.in',
    'https://appdex.fendexlog.in', 
    'http://localhost:5173',
    'http://localhost:3000'
  ],
  credentials: true, // REQUIRED for cookies
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-App-Version', 'X-Requested-With']
}));

// Firebase Admin Init
if (!admin.apps.length) {
  admin.initializeApp();
}
const db = admin.firestore();

// --- CONSTANTS ---
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_in_prod';
const TOKEN_EXPIRY = '24h';
const COOKIE_NAME = 'fendex_auth_token';

// --- ROUTES ---

/**
 * Health Check
 */
app.get('/', (req, res) => {
  res.status(200).send('Fendex Identity Core v1.0.1 [Cookie Secure]');
});

/**
 * AUTH LOGIN
 * Sets HttpOnly, Secure, SameSite=None Cookie
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. Input Validation
    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        message: "Email and password are required." 
      });
    }

    const sanitizedEmail = email.toLowerCase().trim();

    // 2. Query Firestore
    const usersRef = db.collection('users');
    const snapshot = await usersRef.where('email', '==', sanitizedEmail).limit(1).get();

    if (snapshot.empty) {
      console.warn(`[AUTH_FAIL] User not found: ${sanitizedEmail}`);
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const userDoc = snapshot.docs[0];
    const userData = userDoc.data();

    // 3. Status Check
    if (userData.status !== 'ACTIVE') {
      return res.status(403).json({ success: false, message: "Account is inactive or locked." });
    }

    // 4. Password Verification
    if (!userData.passwordHash) {
      return res.status(500).json({ success: false, message: "Account setup incomplete." });
    }

    const match = await bcrypt.compare(password, userData.passwordHash);
    
    if (!match) {
      console.warn(`[AUTH_FAIL] Password mismatch: ${sanitizedEmail}`);
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    // 5. Generate JWT
    const tokenPayload = {
      uid: userDoc.id,
      email: userData.email,
      role: userData.role,
      name: userData.name
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: TOKEN_EXPIRY });

    // 6. Update Last Login (Async)
    userDoc.ref.update({ lastLogin: new Date().toISOString() }).catch(err => console.error("Last login update failed", err));

    console.log(`[AUTH_SUCCESS] ${sanitizedEmail} (${userData.role}) - Setting Cookie`);

    // 7. SET SECURE COOKIE
    // This is the specific fix for the Custom Domain
    res.cookie(COOKIE_NAME, token, {
       httpOnly: true,                // Prevent XSS access
       secure: true,                  // Required for SameSite=None (HTTPS only)
       sameSite: 'none',              // Allow cross-site (if frontend/backend differ) or strict iframe handling
       domain: '.fendexlog.in',       // Wildcard domain allows app.fendexlog.in
       path: '/',
       maxAge: 24 * 60 * 60 * 1000    // 24 Hours
    });

    // 8. Response (Token NOT in body)
    return res.status(200).json({
      success: true,
      user: {
        id: userDoc.id,
        username: userData.username || userData.email,
        name: userData.name,
        email: userData.email,
        role: userData.role,
        status: userData.status,
        linkedEntityId: userData.linkedEntityId || null
      }
    });

  } catch (error) {
    console.error("[SYSTEM_ERR] Login Exception:", error);
    return res.status(500).json({ success: false, message: "Internal System Error" });
  }
});

/**
 * LOGOUT
 */
app.post('/api/auth/logout', (req, res) => {
   res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      domain: '.fendexlog.in',
      path: '/'
   });
   res.status(200).json({ success: true, message: 'Logged out' });
});

// Start Server
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Fendex Backend listening on port ${PORT}`);
});
