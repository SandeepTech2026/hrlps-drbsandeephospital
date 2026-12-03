import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import prisma from '../config/db';
import { logAudit } from '../services/audit.service';
import { Role } from '@prisma/client';
import { IS_PRODUCTION } from '../config/env';

// The reset token is only ever echoed back on a development machine that has
// asked for it explicitly. Returning it to the caller would let anyone reset
// anyone's password, so it is impossible in production.
const EXPOSE_RESET_TOKEN = !IS_PRODUCTION && process.env.EXPOSE_RESET_TOKEN === 'true';
const MIN_PASSWORD_LENGTH = 8;
import {
  signAccessToken,
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllForUser,
  resolvePermissions,
} from '../services/token.service';

const requestMeta = (req: Request) => ({
  userAgent: req.headers['user-agent'],
  ipAddress: req.ip,
});

export const login = async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.isDeleted) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const permissions = await resolvePermissions(user.role);
    const accessToken = await signAccessToken(user.id, user.role, user.hospitalId!);
    const refreshToken = await issueRefreshToken(user.id, requestMeta(req));

    await logAudit(user.id, 'LOGIN', 'AUTHENTICATION', null, null, req.ip);

    res.json({
      accessToken,
      refreshToken,
      token: accessToken, // backward-compat alias
      permissions,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('[auth.login] error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const refresh = async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      res.status(400).json({ error: 'Refresh token is required' });
      return;
    }

    const result = await rotateRefreshToken(refreshToken, requestMeta(req));
    if (!result) {
      res.status(401).json({ error: 'Invalid or expired refresh token', code: 'REFRESH_INVALID' });
      return;
    }

    res.json({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      token: result.accessToken, // backward-compat alias
      permissions: await resolvePermissions(result.role),
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const logout = async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) await revokeRefreshToken(refreshToken);
    res.json({ message: 'Logged out' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const me = async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user || user.isDeleted) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({
      user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role },
      permissions: req.user!.permissions,
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * The owner's own name as printed and shown ("Collected by: ..."). Staff
 * names are set by the owner on the Staff screen; the owner account is not
 * listed there, so it is set here. Only the owner may call this: a member of
 * staff must not be able to rename themselves.
 */
export const updateMyName = async (req: Request, res: Response) => {
  try {
    const raw = req.body?.fullName;
    if (typeof raw !== 'string' || !raw.trim()) {
      res.status(400).json({ error: 'Full name is required' });
      return;
    }
    const fullName = raw.replace(/\s+/g, ' ').trim();
    if (fullName.length > 80) {
      res.status(400).json({ error: 'Full name can be at most 80 characters' });
      return;
    }
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user || user.isDeleted) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (user.fullName !== fullName) {
      await prisma.user.update({ where: { id: user.id }, data: { fullName } });
      await logAudit(user.id, 'UPDATE_OWN_NAME', 'SETTINGS', { fullName: user.fullName }, { fullName }, req.ip, req.headers['user-agent']);
    }
    res.json({ user: { id: user.id, username: user.username, fullName, role: user.role } });
  } catch (error) {
    console.error('[auth.updateMyName] error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createUser = async (req: Request, res: Response) => {
  try {
    const { username, password, role } = req.body;

    if (typeof username !== 'string' || !username.trim()) {
      res.status(400).json({ error: 'Username is required' });
      return;
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
      return;
    }
    if (!Object.values(Role).includes(role)) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }

    // Only SUPER_ADMIN can create users, protected by middleware
    const existingUser = await prisma.user.findUnique({ where: { username } });
    if (existingUser) {
      res.status(400).json({ error: 'Username already exists' });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUser = await prisma.user.create({
      data: {
        username,
        passwordHash,
        role: role as Role,
        // A new user always belongs to the creating admin's hospital.
        hospitalId: req.user!.hospitalId
      }
    });

    await logAudit(
      req.user!.userId,
      'CREATE_USER',
      'USER_MANAGEMENT',
      null,
      { id: newUser.id, username: newUser.username, role: newUser.role },
      req.ip as string
    );

    res.status(201).json({
      id: newUser.id,
      username: newUser.username,
      role: newUser.role
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const requestPasswordReset = async (req: Request, res: Response) => {
  try {
    const { username } = req.body;
    if (typeof username !== 'string' || !username.trim()) {
      res.status(400).json({ error: 'Username is required' });
      return;
    }
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.isDeleted) {
      res.json({ message: 'If the user exists, a reset link has been generated.' });
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 3600000); // 1 hour

    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpiry }
    });

    await logAudit(user.id, 'REQUEST_PASSWORD_RESET', 'AUTHENTICATION', null, null, req.ip as string);

    res.json({
      message: 'If the user exists, a reset link has been generated.',
      ...(EXPOSE_RESET_TOKEN ? { debug_token: resetToken } : {}),
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { username, token, newPassword } = req.body;

    if (typeof username !== 'string' || typeof token !== 'string' || !token) {
      res.status(400).json({ error: 'Invalid or expired token' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
      return;
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.isDeleted || !user.resetToken || user.resetToken !== token || !user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
      res.status(400).json({ error: 'Invalid or expired token' });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: user.id },
      data: { 
        passwordHash, 
        resetToken: null, 
        resetTokenExpiry: null 
      }
    });

    // Sign the account out everywhere so the old password cannot keep a session alive.
    await revokeAllForUser(user.id);

    await logAudit(user.id, 'RESET_PASSWORD', 'AUTHENTICATION', null, null, req.ip as string);

    res.json({ message: 'Password has been reset successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};
