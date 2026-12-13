import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { Role, User } from "../types/user.js";

/** Columnas públicas: nunca se devuelve password_hash. */
const COLUMNS = "id,name,email,phone,company,role,active,created_at";

type UserRow = User & RowDataPacket;
type UserWithHash = User & { password_hash: string } & RowDataPacket;

export const UserModel = {
  async findById(id: string, db: Db = getPool()): Promise<User | null> {
    const [rows] = await db.query<UserRow[]>(
      `SELECT ${COLUMNS} FROM users WHERE id = ?`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByEmailWithHash(email: string, db: Db = getPool()) {
    const [rows] = await db.query<UserWithHash[]>(
      `SELECT ${COLUMNS}, password_hash FROM users WHERE email = ?`,
      [email],
    );
    return rows[0] ?? null;
  },

  async findActiveByEmail(email: string, db: Db = getPool()): Promise<User | null> {
    const [rows] = await db.query<UserRow[]>(
      `SELECT ${COLUMNS} FROM users WHERE email = ? AND active = TRUE`,
      [email],
    );
    return rows[0] ?? null;
  },

  async create(
    data: { id: string; name: string; email: string; passwordHash: string; role: Role },
    db: Db = getPool(),
  ) {
    await db.query(
      "INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
      [data.id, data.name, data.email, data.passwordHash, data.role],
    );
  },

  async updateProfile(
    id: string,
    data: { name: string; phone: string; company: string },
    db: Db = getPool(),
  ) {
    await db.query(
      "UPDATE users SET name = ?, phone = ?, company = ? WHERE id = ?",
      [data.name, data.phone, data.company, id],
    );
  },

  async updatePassword(id: string, passwordHash: string, db: Db = getPool()) {
    await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, id]);
  },

  async updateNameAndActive(
    id: string,
    data: { name: string; active: boolean },
    db: Db = getPool(),
  ) {
    const [result] = await db.query<ResultSetHeader>(
      "UPDATE users SET name = ?, active = ? WHERE id = ?",
      [data.name, data.active, id],
    );
    return result.affectedRows;
  },

  /** Bloquea la fila hasta terminar la transacción (cambios de estado de cuenta). */
  async findByIdForUpdate(id: string, db: Db): Promise<User | null> {
    const [rows] = await db.query<UserRow[]>(
      `SELECT ${COLUMNS} FROM users WHERE id = ? FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  },

  /** Lista para administración, con el último acceso registrado en audit. */
  async listWithLastLogin(db: Db = getPool()): Promise<User[]> {
    const [rows] = await db.query<UserRow[]>(
      `SELECT ${COLUMNS},
        (SELECT MAX(a.created_at) FROM audit a
          WHERE a.actor_id = users.id AND a.action = 'auth.login') AS last_login_at
       FROM users ORDER BY created_at DESC LIMIT 500`,
    );
    return rows;
  },
};
