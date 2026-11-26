import jwt from 'jsonwebtoken';
import env from '../config/env.js';

export const signAccessToken = ({ sub, role, rolId, tokenVersion }) => {
  return jwt.sign({ sub, role, rolId, tokenVersion }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, env.jwtSecret);
};
