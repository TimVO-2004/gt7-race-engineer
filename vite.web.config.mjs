import tailwindcss from '@tailwindcss/vite'
import {defineConfig} from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins:[react(), tailwindcss(), {
    name: "production-dashboard-csp",
    apply: "build",
    transformIndexHtml() {
      return [{
        tag: "meta",
        attrs: {
          "http-equiv": "Content-Security-Policy",
          content: "default-src 'none'; font-src 'self'; script-src 'self' https://*.europe-west1.firebasedatabase.app https://*.firebaseio.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.europe-west1.firebasedatabase.app wss://*.europe-west1.firebasedatabase.app https://*.firebaseio.com wss://*.firebaseio.com; frame-src 'self'; base-uri 'none'; form-action 'none'"
        },
        injectTo: "head-prepend"
      }]
    }
  }], publicDir:"../public", envDir:process.cwd(), base:"./",
  build:{outDir:"../dist-web", emptyOutDir:true},
  server:{fs:{allow:[process.cwd()]}}
})
