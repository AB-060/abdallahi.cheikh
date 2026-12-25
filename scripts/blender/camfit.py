"""Camera solving helpers: perspective projection, orbit-parameterised PnP, 2D TPS."""
import numpy as np


def dlt(X, x):
    A = []
    for (Xw, Yw, Zw), (u, v) in zip(X, x):
        A.append([Xw, Yw, Zw, 1, 0, 0, 0, 0, -u * Xw, -u * Yw, -u * Zw, -u])
        A.append([0, 0, 0, 0, Xw, Yw, Zw, 1, -v * Xw, -v * Yw, -v * Zw, -v])
    _, _, Vt = np.linalg.svd(np.array(A))
    return Vt[-1].reshape(3, 4)


def proj(Pm, X):
    h = np.hstack([X, np.ones((len(X), 1))]) @ Pm.T
    return h[:, :2] / h[:, 2:3]


def rotz(a):
    c, s_ = np.cos(a), np.sin(a); return np.array([[c, -s_, 0], [s_, c, 0], [0, 0, 1]])


def rotx(a):
    c, s_ = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]])


R0 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # world -> camera for a frontal view


def cam_from(p, centre, w, h):
    yaw, pitch, roll, dist, ox, oy, oz, f = p
    Q = rotz(yaw) @ rotx(pitch)
    C = centre + np.array([ox, oy, oz]) + Q @ np.array([0, -dist, 0])
    cr, sr = np.cos(roll), np.sin(roll)
    Rr = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    R = Rr @ R0 @ Q.T
    K = np.array([[f, 0, w / 2], [0, f, h / 2], [0, 0, 1]])
    return K @ np.hstack([R, (-R @ C)[:, None]]), C


def pnp(X, x, w, h):
    from scipy.optimize import least_squares
    centre = X.mean(0)
    best = None
    for yaw0 in np.radians([-50, -25, 0, 25, 50]):
        for pitch0 in np.radians([-25, 0, 25]):
            p0 = [yaw0, pitch0, 0, 0.6, 0, 0, 0, 1.0 * max(w, h)]
            def res(p):
                Pm, _ = cam_from(p, centre, w, h)
                return (proj(Pm, X) - x).ravel()
            r = least_squares(res, p0, loss="soft_l1", f_scale=3.0,
                              bounds=([-np.pi, -1.2, -1, 0.15, -.1, -.1, -.1, 0.3 * max(w, h)],
                                      [np.pi, 1.2, 1, 3.0, .1, .1, .1, 3 * max(w, h)]))
            if best is None or r.cost < best.cost:
                best = r
    return cam_from(best.x, centre, w, h), best.x


def tps2d(src, dst, q, lam=50.0):
    n = len(src)
    def U(r):
        return np.where(r > 0, r ** 2 * np.log(r + 1e-12), 0)
    K = U(np.linalg.norm(src[:, None] - src[None], axis=2))
    Pp = np.hstack([np.ones((n, 1)), src])
    A = np.zeros((n + 3, n + 3)); A[:n, :n] = K + lam * np.eye(n); A[:n, n:] = Pp; A[n:, :n] = Pp.T
    rhs = np.zeros((n + 3, 2)); rhs[:n] = dst - src
    sol = np.linalg.solve(A, rhs)
    out = q.copy()
    for i in range(0, len(q), 4000):
        qq = q[i:i + 4000]
        out[i:i + 4000] += U(np.linalg.norm(qq[:, None] - src[None], axis=2)) @ sol[:n] + np.hstack([np.ones((len(qq), 1)), qq]) @ sol[n:]
    return out


