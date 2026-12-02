<script lang="ts">
	import '@ruckc/truss-ui/styles.css';
	import { Toaster } from '@ruckc/truss-ui';
	let { children } = $props();
</script>

{@render children()}
<Toaster />
