// Endereço da home pública, sempre COM a barra no final: "/hemovida/" no site publicado.
// O servidor da escola não abre "/hemovida" sem a barra (dá 404), e o <Link> do Next gera justamente esse
// endereço sem barra quando o destino é a raiz. Por isso os links para a home usam <a href={HOME_PUBLICA}>.
export const HOME_PUBLICA = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;