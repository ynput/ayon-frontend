// How ayon-frontend keeps a session: the token in localStorage (axios requests read it from
// there, see axios.ts) and in a cookie (for <img>, <video> and downloads). Shared so the addon dev
// shell does the same.
export const storeAccessToken = (accessToken: string) => {
  localStorage.setItem('accessToken', accessToken)
  document.cookie = `accessToken=${accessToken}; path=/; max-age=86400`
}

export const clearAccessToken = () => {
  localStorage.removeItem('accessToken')
  document.cookie = 'accessToken=; path=/; max-age=0'
}
