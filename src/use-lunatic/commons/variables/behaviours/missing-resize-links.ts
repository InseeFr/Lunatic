import type { LunaticComponentDefinition, LunaticSource } from '../../../type';
import { hasComponentType } from '../../component';
import isPaginatedLoop from '../../pagination/is-paginated-loop';

function addLink(
	links: Map<string, Set<string>>,
	name: string,
	linked: string
) {
	const entries = links.get(name) ?? new Set<string>();
	entries.add(linked);
	links.set(name, entries);
}

export function getMissingResizeLinks(source: LunaticSource) {
	const markersByResponse = new Map<string, Set<string>>();
	const preservedLinks = new Map<string, Set<string>>();
	if (!source.missingBlock || !source.resizing) {
		return { markersByResponse, preservedLinks };
	}

	const scopes = new Map<string, LunaticComponentDefinition | undefined>();
	const markers = new Set<string>();
	const responses = new Set<string>();
	const collected = new Map(
		source.variables
			.filter((variable) => variable.variableType === 'COLLECTED')
			.map((variable) => [variable.name, variable])
	);
	const record = (
		name: string | undefined,
		scope: LunaticComponentDefinition | undefined,
		names: Set<string>
	) => {
		if (!name || !collected.has(name)) return;
		names.add(name);
		// A variable rendered at different iteration levels has no single scope.
		scopes.set(
			name,
			!scopes.has(name) || scopes.get(name) === scope ? scope : undefined
		);
	};
	const visit = (
		component: LunaticComponentDefinition,
		scope?: LunaticComponentDefinition,
		root = false
	) => {
		if ('missingResponse' in component)
			record(component.missingResponse?.name, scope, markers);
		if ('response' in component)
			record(component.response?.name, scope, responses);
		if ('responses' in component) {
			for (const { response, detail } of component.responses ?? []) {
				record(response.name, scope, responses);
				record(detail?.response.name, scope, responses);
			}
		}
		if (component.componentType === 'Suggester') {
			record(component.arbitrary?.response.name, scope, responses);
			for (const { name } of component.optionResponses ?? [])
				record(name, scope, responses);
		}
		if ('options' in component && Array.isArray(component.options)) {
			for (const option of component.options ?? []) {
				if ('detail' in option)
					record(option.detail?.response.name, scope, responses);
			}
		}

		// Questions and table cells use their parent's pager iteration.
		if (component.componentType === 'Table') {
			for (const cell of component.body.flat()) {
				if (hasComponentType(cell)) visit(cell, scope);
			}
		}
		if ('components' in component) {
			const childScope =
				component.componentType === 'Question'
					? scope
					: root && isPaginatedLoop(component)
						? component
						: undefined;
			for (const child of component.components) visit(child, childScope);
		}
	};
	for (const component of source.components ?? [])
		visit(component, undefined, true);

	const responsesByMarker = new Map<string, Set<string>>();
	for (const [name, links] of Object.entries(source.missingBlock)) {
		for (const linked of links) {
			const [marker, response] = markers.has(name)
				? [name, linked]
				: [linked, name];
			const markerVariable = collected.get(marker);
			const responseVariable = collected.get(response);
			if (
				!markerVariable ||
				!responseVariable ||
				!markers.has(marker) ||
				!responses.has(response) ||
				responses.has(marker) ||
				markers.has(response) ||
				!scopes.get(marker) ||
				scopes.get(marker) !== scopes.get(response) ||
				(markerVariable.dimension !== undefined &&
					markerVariable.dimension !== 1) ||
				(responseVariable.dimension !== undefined &&
					responseVariable.dimension !== 1) ||
				(markerVariable.iterationReference &&
					responseVariable.iterationReference &&
					markerVariable.iterationReference !==
						responseVariable.iterationReference)
			) {
				continue;
			}
			addLink(responsesByMarker, marker, response);
		}
	}

	for (const [marker, linkedResponses] of responsesByMarker) {
		// An added marker write must not clear a variable outside this scope.
		if (source.missingBlock[marker]?.some((name) => !linkedResponses.has(name)))
			continue;
		for (const response of linkedResponses) {
			addLink(markersByResponse, response, marker);
			addLink(preservedLinks, response, marker);
			addLink(preservedLinks, marker, response);
		}
	}
	return { markersByResponse, preservedLinks };
}
