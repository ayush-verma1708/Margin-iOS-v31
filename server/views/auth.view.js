export function userView(user) {
  return { id: user.id, email: user.email };
}

export function sessionView(user, token) {
  return { user: userView(user), token };
}
