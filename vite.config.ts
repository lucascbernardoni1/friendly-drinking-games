import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';

/**
 * Caminho base do site. Vazio em dev e em build local; no CI vem da saída
 * `base_path` do actions/configure-pages (ex.: "/friendly-drinking-games" num
 * project site, "" num `<user>.github.io` ou com domínio próprio).
 */
function basePath(value: string | undefined): '' | `/${string}` {
	if (!value) return '';
	if (!value.startsWith('/') || value.endsWith('/')) {
		throw new Error(`BASE_PATH inválido: "${value}". Use vazio ou algo como "/meu-repo".`);
	}
	return value as `/${string}`;
}

export default defineConfig(({ mode }) => ({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Força runes mode no projeto inteiro (exceto dependências em node_modules).
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			paths: {
				// Lê BASE_PATH do ambiente sem precisar de @types/node.
				base: basePath(loadEnv(mode, '.', 'BASE_PATH').BASE_PATH)
			},
			adapter: adapter({
				pages: 'build',
				assets: 'build',
				// GitHub Pages serve 404.html para qualquer caminho desconhecido.
				fallback: '404.html'
			})
		})
	]
}));
