import {defineConfig} from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins:[react()], envDir:process.cwd(), base:"./",
  build:{outDir:"../dist-web", emptyOutDir:true},
  server:{fs:{allow:[process.cwd()]}}
})
