"use client";

import { KeyRound, Pencil, Plus, ShieldCheck, ShieldOff, UserCheck, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  createUserAction,
  resetPasswordAction,
  setUserActiveAction,
  updateUserAction,
} from "@/app/(staff)/configuracion/actions";
import { Field, FormDialog, NONE } from "@/components/config/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/auth/roles";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  twoFactorEnabled: boolean;
  driverId: string | null;
  driverName: string | null;
}
type DriverOption = { id: string; name: string };

/** Contraseña aleatoria legible (sin caracteres ambiguos) para entregar al usuario. */
function randomPassword(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(16));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function UsersManager({
  users,
  drivers,
  meId,
}: {
  users: UserRow[];
  drivers: DriverOption[];
  meId: string;
}) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <CreateUserDialog drivers={drivers} />
      </div>
      <div className="overflow-x-auto rounded-xl border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuario</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>2FA</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className={u.active ? "" : "opacity-60"}>
                <TableCell>
                  <span className="font-medium">{u.name}</span>
                  <span className="block text-xs text-muted-foreground">{u.email}</span>
                </TableCell>
                <TableCell>
                  {ROLE_LABELS[u.role]}
                  {u.driverName && (
                    <span className="block text-xs text-muted-foreground">{u.driverName}</span>
                  )}
                </TableCell>
                <TableCell>
                  {u.twoFactorEnabled ? (
                    <Badge variant="secondary">
                      <ShieldCheck aria-hidden /> Activa
                    </Badge>
                  ) : (
                    <Badge variant={u.role === "ADMIN" ? "destructive" : "outline"}>
                      <ShieldOff aria-hidden /> No
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  {u.active ? "Activo" : <Badge variant="secondary">Desactivado</Badge>}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <EditUserDialog user={u} drivers={drivers} disabled={u.id === meId} />
                  <ResetPasswordDialog user={u} />
                  {u.id !== meId && <ToggleActive user={u} />}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function RoleAndDriver({
  role,
  driverId,
  drivers,
  onRole,
  onDriver,
  errors,
  prefix,
}: {
  role: Role;
  driverId: string | null;
  drivers: DriverOption[];
  onRole: (r: Role) => void;
  onDriver: (d: string | null) => void;
  errors: Record<string, string>;
  prefix: string;
}) {
  return (
    <>
      <Field id={`${prefix}-role`} label="Rol" error={errors.role}>
        <Select value={role} onValueChange={(r) => onRole(r as Role)}>
          <SelectTrigger id={`${prefix}-role`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {role === "DRIVER" && (
        <Field id={`${prefix}-driver`} label="Chofer vinculado" error={errors.driverId}>
          <Select value={driverId ?? NONE} onValueChange={(d) => onDriver(d === NONE ? null : d)}>
            <SelectTrigger id={`${prefix}-driver`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Elige un chofer</SelectItem>
              {drivers.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    </>
  );
}

function CreateUserDialog({ drivers }: { drivers: DriverOption[] }) {
  const router = useRouter();
  const [v, setV] = useState({
    name: "",
    email: "",
    role: "TRAFFIC_MANAGER" as Role,
    driverId: null as string | null,
    password: randomPassword(),
  });
  return (
    <FormDialog
      trigger={
        <Button>
          <Plus aria-hidden /> Nuevo usuario
        </Button>
      }
      title="Nuevo usuario"
      description="Copia la contraseña y entrégasela al usuario por un canal seguro. Podrá cambiarla en «Mi cuenta»."
      submitLabel="Crear usuario"
      onSubmit={async () => {
        const res = await createUserAction(v);
        if (res.ok) {
          router.refresh();
          setV({
            name: "",
            email: "",
            role: "TRAFFIC_MANAGER",
            driverId: null,
            password: randomPassword(),
          });
        }
        return res;
      }}
    >
      {(errors) => (
        <>
          <Field id="u-name" label="Nombre" error={errors.name}>
            <Input
              id="u-name"
              value={v.name}
              onChange={(e) => setV({ ...v, name: e.target.value })}
              required
            />
          </Field>
          <Field id="u-email" label="Email" error={errors.email}>
            <Input
              id="u-email"
              type="email"
              autoComplete="off"
              value={v.email}
              onChange={(e) => setV({ ...v, email: e.target.value })}
              required
            />
          </Field>
          <RoleAndDriver
            prefix="u"
            errors={errors}
            drivers={drivers}
            role={v.role}
            driverId={v.driverId}
            onRole={(role) => setV({ ...v, role })}
            onDriver={(driverId) => setV({ ...v, driverId })}
          />
          <Field id="u-pass" label="Contraseña inicial" error={errors.password}>
            <div className="flex gap-2">
              <Input
                id="u-pass"
                value={v.password}
                autoComplete="new-password"
                onChange={(e) => setV({ ...v, password: e.target.value })}
                className="font-mono"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setV({ ...v, password: randomPassword() })}
              >
                Generar
              </Button>
            </div>
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function EditUserDialog({
  user,
  drivers,
  disabled,
}: {
  user: UserRow;
  drivers: DriverOption[];
  disabled: boolean;
}) {
  const router = useRouter();
  const [role, setRole] = useState<Role>(user.role);
  const [driverId, setDriverId] = useState<string | null>(user.driverId);
  const options =
    user.driverId && !drivers.some((d) => d.id === user.driverId)
      ? [...drivers, { id: user.driverId, name: user.driverName ?? "Chofer inactivo" }]
      : drivers;
  return (
    <FormDialog
      trigger={
        <Button variant="ghost" size="icon" disabled={disabled} aria-label={`Editar ${user.name}`}>
          <Pencil aria-hidden />
        </Button>
      }
      title={`Editar ${user.name}`}
      onSubmit={async () => {
        const res = await updateUserAction({
          userId: user.id,
          role,
          driverId: role === "DRIVER" ? driverId : null,
        });
        if (res.ok) router.refresh();
        return res;
      }}
    >
      {(errors) => (
        <RoleAndDriver
          prefix={`e-${user.id}`}
          errors={errors}
          drivers={options}
          role={role}
          driverId={driverId}
          onRole={setRole}
          onDriver={setDriverId}
        />
      )}
    </FormDialog>
  );
}

function ResetPasswordDialog({ user }: { user: UserRow }) {
  const [password, setPassword] = useState(randomPassword);
  return (
    <FormDialog
      trigger={
        <Button variant="ghost" size="icon" aria-label={`Cambiar contraseña de ${user.name}`}>
          <KeyRound aria-hidden />
        </Button>
      }
      title={`Nueva contraseña para ${user.name}`}
      description="Se cerrarán sus sesiones abiertas. Entrégale la contraseña por un canal seguro."
      submitLabel="Cambiar contraseña"
      onSubmit={() => resetPasswordAction({ userId: user.id, password })}
    >
      {(errors) => (
        <Field id={`p-${user.id}`} label="Contraseña" error={errors.password}>
          <div className="flex gap-2">
            <Input
              id={`p-${user.id}`}
              value={password}
              autoComplete="new-password"
              onChange={(e) => setPassword(e.target.value)}
              className="font-mono"
            />
            <Button type="button" variant="outline" onClick={() => setPassword(randomPassword())}>
              Generar
            </Button>
          </div>
        </Field>
      )}
    </FormDialog>
  );
}

function ToggleActive({ user }: { user: UserRow }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={pending}
      aria-label={user.active ? `Desactivar ${user.name}` : `Activar ${user.name}`}
      onClick={() =>
        start(async () => {
          const res = await setUserActiveAction({ userId: user.id, active: !user.active });
          if (!res.ok) return void toast.error(res.error);
          toast.success(user.active ? "Usuario desactivado" : "Usuario activado");
          router.refresh();
        })
      }
    >
      {user.active ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
    </Button>
  );
}
