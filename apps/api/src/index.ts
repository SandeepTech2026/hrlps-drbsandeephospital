import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { corsOriginOption, TRUST_PROXY } from './config/env';
import { requireModule, enabledModules } from './config/modules';
import { initSocket } from './services/socket.service';
import authRoutes from './routes/auth.routes';
import patientRoutes from './routes/patient.routes';
import opRoutes from './routes/op.routes';
import consultationRoutes from './routes/consultation.routes';
import inventoryRoutes from './routes/inventory.routes';
import pharmacyRoutes from './routes/pharmacy.routes';
import servicesRoutes from './routes/services.routes';
import labRoutes from './routes/lab.routes';
import reportRoutes from './routes/report.routes';
import dashboardRoutes from './routes/dashboard.routes';
import staffRoutes from './routes/staff.routes';
import lookupRoutes from './routes/lookup.routes';
import departmentRoutes from './routes/department.routes';
import labTestRoutes from './routes/labtest.routes';
import appointmentRoutes from './routes/appointment.routes';
import rbacRoutes from './routes/rbac.routes';
import branchRoutes from './routes/branch.routes';
import hospitalRoutes from './routes/hospital.routes';
import notificationRoutes from './routes/notification.routes';
import auditRoutes from './routes/audit.routes';
import queueRoutes from './routes/queue.routes';

// Phase 2 Routes
import facilitiesRoutes from './routes/facilities.routes';
import admissionsRoutes from './routes/admissions.routes';
import surgeriesRoutes from './routes/surgeries.routes';
import proceduresRoutes from './routes/procedures.routes';
import financeRoutes from './routes/finance.routes';
import leakageRoutes from './routes/leakage.routes';

// Phase 3 Routes
import hrRoutes from './routes/hr.routes';
import insuranceRoutes from './routes/insurance.routes';
import portalRoutes from './routes/portal.routes';

const app = express();
const PORT = process.env.PORT || 5000;

if (TRUST_PROXY !== undefined) app.set('trust proxy', TRUST_PROXY);

app.use(cors({ origin: corsOriginOption }));
// Allow the role apps to read API responses and protected media even when
// hosted on a separate cloud domain (e.g. Vercel frontends + Render API).
// Access is still restricted by CORS_ORIGINS and JWT auth.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(morgan('dev'));
app.use(express.json());

// Patient photos are kept in this folder. It is NOT served as public files:
// a photo is read through GET /api/patients/photo/:fileName, by signed-in
// staff only (patient.controller.ts).
const uploadsDir = path.join(__dirname, '../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/op-visits', opRoutes);
app.use('/api/consultations', consultationRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/pharmacy', pharmacyRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/lab', labRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/lookups', lookupRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/labtests', labTestRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/hospital', hospitalRoutes);
app.use('/api/notifications', requireModule('notifications'), notificationRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/queue', queueRoutes);

// Modules still being built. Each stays switched off (404) unless it is named
// in ENABLED_MODULES; see src/config/modules.ts.
app.use('/api/facilities', requireModule('ip'), facilitiesRoutes);
app.use('/api/admissions', requireModule('ip'), admissionsRoutes);
app.use('/api/surgeries', requireModule('ot'), surgeriesRoutes);
app.use('/api/procedures', requireModule('procedures'), proceduresRoutes);
app.use('/api/finance', requireModule('finance'), financeRoutes);
app.use('/api/leakage', requireModule('leakage'), leakageRoutes);

app.use('/api/hr', requireModule('hr'), hrRoutes);
app.use('/api/insurance', requireModule('insurance'), insuranceRoutes);
app.use('/api/portal', portalRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK' });
});

const server = http.createServer(app);
initSocket(server);

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  const modules = enabledModules();
  console.log(`Optional modules switched on: ${modules.length > 0 ? modules.join(', ') : 'none'}`);
});
