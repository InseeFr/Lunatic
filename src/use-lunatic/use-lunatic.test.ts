import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import sourceLogement from '../stories/questionnaires/logement/source.json';
import sourceSimpsons from '../stories/questionnaires/simpsons/source.json';
import sourceOverview from '../stories/behaviour/overview/sourceLoop.json';
import sourceCheckboxGroup from '../stories/checkbox/sourceGroup.json';
import sourceRoundabout from '../stories/roundabout/source.json';
import sourcePaginatedLoop from '../stories/loop/source-paginated.json';
import sourceCleaningLoop from '../stories/behaviour/cleaning/source-loop.json';
import sourceCleaningResizing from '../stories/behaviour/resizing/source-resizing-cleaning.json';
import type { LunaticSource, PageTag } from './type';
import { useLunatic } from './use-lunatic';
import { useCallback } from 'react';
import { dataFromObject } from '../utils/object';
import { useTrackChanges } from '../hooks/use-track-changes';
import { getQuestionnaireData } from './commons/variables/get-questionnaire-data';
import { LunaticVariablesStore } from './commons/variables/lunatic-variables-store';

describe('use-lunatic()', () => {
	const defaultParams = [sourceSimpsons, dataFromObject({}), {}] as const;

	it('should initialize correctly', () => {
		const { result } = renderHook(() => useLunatic(...defaultParams));
		expect(result.current.pager.page).toBe(1);
		expect(result.current.pager.lastReachedPage).toBe('1');
		expect(result.current.pager.maxPage).toBe(40);
	});
	it('should go to the next page correcly', () => {
		const { result } = renderHook(() => useLunatic(...defaultParams));
		expect(result.current.pager.page).toBe(1);
		expect(result.current.pager.lastReachedPage).toBe('1');
		act(() => {
			result.current.goNextPage();
		});
		expect(result.current.pager.page).toBe(2);
		expect(result.current.pager.lastReachedPage).toBe('2');
	});
	it('should jump to a specific page', () => {
		const params = [
			sourceSimpsons,
			dataFromObject({
				COMMENT: 'Hello world',
				READY: true,
				NB_CHAR: 2,
				NAME_CHAR: ['a', 'b'],
			}),
			{
				initialPage: '38.1#1',
			},
		] as const;
		const { result } = renderHook(() => useLunatic(...params));
		const components = result.current.getComponents();
		expect(result.current.pager.lastReachedPage).toBe('38.1#1');
		expect(result.current.pager.iteration).toBe(0);
		expect(result.current.pager.subPage).toBe(0);
		expect(result.current.pager.page).toBe(38);
		expect(components[0].id).toBe('kiq5xw5p');
	});

	describe('handleChange()', () => {
		it('should change variable value', () => {
			const { result } = renderHook(() => useLunatic(...defaultParams));
			act(() => {
				result.current.handleChanges([
					{
						name: 'COMMENT',
						value: 'Mon commentaire',
					},
				]);
			});
			act(() => {
				expect(
					result.current.getData(false, ['COMMENT']).COLLECTED!.COMMENT
						.COLLECTED
				).toBe('Mon commentaire');
			});
		});
		it('should ignore iteration for scalar value', () => {
			const { result } = renderHook(() => useLunatic(...defaultParams));
			act(() => {
				result.current.handleChanges([
					{
						name: 'COMMENT',
						value: 'Mon commentaire 2',
						iteration: [1],
						ignoreIterationOnScalar: true,
					},
				]);
			});
			act(() => {
				expect(
					result.current.getData(false, ['COMMENT']).COLLECTED!.COMMENT
						.COLLECTED
				).toBe('Mon commentaire 2');
			});
		});
	});

	describe('Provider', () => {
		it('should not generate a new Provider every render', () => {
			const { result } = renderHook(() => {
				const missingStrategy = useCallback(() => {}, []);
				return useLunatic(sourceSimpsons, undefined, {
					management: false,
					missing: false,
					missingStrategy,
					shortcut: false,
					missingShortcut: { dontKnow: '1', refused: '2' },
					dontKnowButton: 'DK',
					refusedButton: 'RF',
					componentsOptions: {
						detailAlwaysDisplayed: false,
						disableRosterForLoopDeleteRowButton: false,
					},
				});
			});

			const oldProvider = result.current.Provider;

			act(() => {
				result.current.goNextPage();
			});
			expect(result.current.Provider).toBe(oldProvider);
		});
	});

	describe('overview', () => {
		const lunaticConfigurationWithoutOverview = {
			management: false,
			activeControls: false,
			initialPage: '1' as PageTag,
			getStoreInfo: () => {},
			missing: false,
			shortcut: false,
			activeGoNextForMissing: false,
			showOverview: false,
			filterDescription: true,
		};

		const lunaticConfiguration = {
			...lunaticConfigurationWithoutOverview,
			withOverview: true,
		};

		const advancedQestionnaireData = dataFromObject({ CADR: '1' });

		it('should not calculate overview by default', function () {
			const { result } = renderHook(() =>
				useLunatic(
					sourceLogement,
					undefined,
					lunaticConfigurationWithoutOverview
				)
			);
			const overview = result.current.overview;
			expect(overview).toHaveLength(0);
		});
		it('should make the first sequence visible', function () {
			const { result } = renderHook(() =>
				useLunatic(sourceLogement, undefined, {
					...lunaticConfiguration,
				})
			);
			const overview = result.current.overview;
			expect(overview).toHaveLength(11);
			expect(overview[0].reached).toEqual(true);
			expect(overview[1].reached).toEqual(false);
		});
		it('should be empty when no hierarchy', function () {
			const { result } = renderHook(() =>
				useLunatic(sourceCheckboxGroup, undefined, lunaticConfiguration)
			);
			expect(result.current.overview).toHaveLength(0);
		});

		describe('with initial data', function () {
			it('should make second sequence visible', function () {
				const { result } = renderHook(() =>
					useLunatic(sourceLogement, advancedQestionnaireData, {
						...lunaticConfiguration,
						initialPage: '16',
					})
				);
				const overview = result.current.overview;
				expect(overview).toHaveLength(11);
				expect(overview[0].reached).toEqual(true);
				expect(overview[1].reached).toEqual(true);
			});
		});

		describe('with loop', function () {
			const data = dataFromObject({
				T_NHAB: 3,
				T_PRENOM: ['Quentin', 'Luna', 'Paul'],
			});

			it('should work with loop', async () => {
				const { result } = renderHook(() =>
					useLunatic(sourceOverview, data, lunaticConfiguration)
				);

				// 4 sequences, and we loop twice on the second one
				expect(result.current.overview.length).toBe(5);
				expect(result.current.overview[0].label).toBe(
					'I - Habitants du logement'
				);
				expect(result.current.overview[0].page).toBe('1');
				expect(result.current.overview[1].label).toBe(
					'II - Boucle sur séquence pour  Luna (qui filtre la première itération)'
				);
				expect(result.current.overview[1].page).toBe('4.1#2');
				expect(result.current.overview[2].label).toBe(
					'II - Boucle sur séquence pour  Paul (qui filtre la première itération)'
				);
				expect(result.current.overview[2].page).toBe('4.1#3');

				// 3rd sequence has only one subsequence, and we loop over it
				expect(result.current.overview[3].children.length).toBe(2);
				expect(result.current.overview[3].children[0].page).toBe('6.1#2');
				expect(result.current.overview[3].children[1].page).toBe('6.1#3');

				// It would be nice to test that each label is correct, currently we have issue about expression execution in subsequence in tests only.
			});
			it('should handle initialPage', async () => {
				const { result } = renderHook(() =>
					useLunatic(sourceOverview, data, {
						...lunaticConfiguration,
						initialPage: '6.1#2',
					})
				);

				// 4 sequences, and we loop twice on the second one
				expect(result.current.overview.length).toBe(5);
				expect(result.current.overview[1].reached).toBe(true);
				expect(result.current.overview[3].children[0].reached).toBe(true);
				expect(result.current.overview[3].children[1].reached).toBe(false);
				expect(result.current.overview[4].reached).toBe(false);

				expect(result.current.overview[3].current).toBe(true);
				expect(result.current.overview[3].children[0].current).toBe(true);
			});
		});
	});

	describe('active filters', () => {
		const lunaticConfiguration = {
			management: false,
			activeControls: false,
			initialPage: '1' as PageTag,
			getStoreInfo: () => {},
			missing: false,
			shortcut: false,
			activeGoNextForMissing: false,
			showOverview: false,
			filterDescription: true,
		};

		it('should filter out some components by default', function () {
			const { result } = renderHook(() =>
				useLunatic(sourceLogement, undefined, lunaticConfiguration)
			);
			act(() => result.current.goToPage({ page: '3' }));
			const currentPage = result.current.pageTag;
			expect(currentPage).not.toBe('3');
		});
		it('should filter out some components when activeFilters is ALL', function () {
			const { result } = renderHook(() =>
				useLunatic(sourceLogement, undefined, {
					...lunaticConfiguration,
					activeFilters: 'ALL',
				})
			);
			act(() => result.current.goToPage({ page: '3' }));
			const currentPage = result.current.pageTag;
			expect(currentPage).not.toBe('3');
		});
		it('should not filter any component when activeFilters is NONE', function () {
			const { result } = renderHook(() =>
				useLunatic(sourceLogement, undefined, {
					...lunaticConfiguration,
					activeFilters: 'NONE',
				})
			);
			act(() => result.current.goToPage({ page: '3' }));
			const currentPage = result.current.pageTag;
			expect(currentPage).toBe('3');

			const components = result.current.getComponents();
			expect(components.length).toBe(1);
		});
		it('should not filter any component when activeFilters is DISABLED', function () {
			const { result } = renderHook(() =>
				useLunatic(sourceLogement, undefined, {
					...lunaticConfiguration,
					activeFilters: 'DISABLED',
				})
			);
			act(() => result.current.goToPage({ page: '3' }));
			const currentPage = result.current.pageTag;
			expect(currentPage).toBe('3');

			const components = result.current.getComponents();
			expect(components.length).toBe(1);
		});
	});

	describe('cleaning', () => {
		it('should handle cleaning in a loop', () => {
			const { result } = renderHook(() =>
				useLunatic(sourceCleaningLoop, undefined)
			);
			act(() => {
				result.current.handleChanges([
					{
						name: 'PRENOM',
						value: ['John', 'Doe', 'Marc'],
					},
				]);
				// Go in the first iteration (commit the resizing)
				result.current.goNextPage();
				result.current.goNextPage();
			});
			act(() => {
				result.current.handleChanges(
					[0, 1, 2].map((i) => ({ name: 'AGE', value: 18, iteration: [i] }))
				);
			});
			const expectCollectedAgeToEqual = (expectation: unknown[]) => {
				expect(result.current.getData(false).COLLECTED?.AGE.COLLECTED).toEqual(
					expectation
				);
			};
			expectCollectedAgeToEqual([18, 18, 18]);
			act(() => {
				result.current.handleChanges([
					{
						name: 'HIDE_AGE',
						value: true,
						iteration: [0],
					},
				]);
			});
			expectCollectedAgeToEqual([null, 18, 18]);
		});
	});

	describe('resizing', () => {
		it('should resize after cleaning', () => {
			const spy = vi.fn();
			const { result } = renderHook(() =>
				useLunatic(sourceCleaningResizing, undefined, {
					onChange: spy,
				})
			);
			act(() => result.current.handleChanges([{ name: 'NB', value: 3 }]));
			expect(
				result.current.getData(true).COLLECTED?.PRENOMS?.COLLECTED
			).toEqual([null, null, null]);
			act(() => result.current.handleChanges([{ name: 'NB', value: 2 }]));
			expect(
				result.current.getData(true).COLLECTED?.PRENOMS?.COLLECTED
			).toEqual([null, null]);
		});
	});

	describe('missing responses in a resizing loop', () => {
		const source: LunaticSource = {
			maxPage: '2',
			variables: ['NB', 'NAME', 'AGE', 'AGE_MISSING'].map((name) => ({
				name,
				variableType: 'COLLECTED',
			})),
			resizing: {
				NB: { size: 'cast(NB,integer)', variables: ['NAME', 'AGE'] },
			},
			missingBlock: { AGE: ['AGE_MISSING'], AGE_MISSING: ['AGE'] },
			components: [
				{
					id: 'count',
					componentType: 'InputNumber',
					page: '1',
					response: { name: 'NB' },
				},
				{
					id: 'rows',
					componentType: 'Loop',
					page: '2',
					maxPage: '1',
					paginatedLoop: true,
					iterations: { type: 'VTL', value: 'cast(NB,integer)' },
					loopDependencies: ['NB'],
					components: [
						{
							id: 'name',
							componentType: 'Input',
							page: '2.1',
							response: { name: 'NAME' },
						},
						{
							id: 'age',
							componentType: 'InputNumber',
							page: '2.1',
							response: { name: 'AGE' },
							missingResponse: { name: 'AGE_MISSING' },
						},
					],
				},
			],
		};

		it('keeps the existing missing response when adding an iteration', () => {
			const onVariableChange = vi.fn();
			const data = dataFromObject({
				NB: 1,
				NAME: ['Alice'],
				AGE: [null],
				AGE_MISSING: ['DK'],
			});
			const { result } = renderHook(() =>
				useLunatic(source, data, { onVariableChange })
			);

			act(() => result.current.handleChanges([{ name: 'NB', value: 2 }]));
			expect(result.current.getData(false).COLLECTED).toMatchObject({
				NAME: { COLLECTED: ['Alice', null] },
				AGE: { COLLECTED: [null, null] },
				AGE_MISSING: { COLLECTED: ['DK', null] },
			});
			const changes = onVariableChange.mock.calls.map(([change]) => change);
			expect(changes.filter(({ name }) => name === 'AGE_MISSING')).toEqual([
				{ name: 'AGE_MISSING', value: ['DK', null], cause: 'resizing' },
			]);
		});

		it.each([
			{ shape: 'absent', marker: {}, expected: undefined },
			{ shape: 'null', marker: { AGE_MISSING: null }, expected: null },
			{
				shape: 'an empty array',
				marker: { AGE_MISSING: [] },
				expected: [null, null],
			},
		])(
			'resizes a loop with a marker initially $shape',
			({ marker, expected }) => {
				const data = dataFromObject({ NB: 1, AGE: [null], ...marker });
				const { result } = renderHook(() => useLunatic(source, data));

				act(() => result.current.handleChanges([{ name: 'NB', value: 2 }]));
				const collected = result.current.getData(false).COLLECTED;
				expect(collected?.AGE.COLLECTED).toEqual([null, null]);
				expect(collected?.AGE_MISSING.COLLECTED).toStrictEqual(expected);
			}
		);

		it('keeps the existing resize behavior of a non-paginated loop', () => {
			const blockSource: LunaticSource = {
				...source,
				components: source.components.map((component) =>
					component.componentType === 'Loop'
						? {
								...component,
								paginatedLoop: false,
								iterations: { type: 'VTL', value: 'cast(NB,integer)' },
							}
						: component
				),
			};
			const data = dataFromObject({
				NB: 1,
				AGE: [null],
				AGE_MISSING: ['DK'],
			});
			const { result } = renderHook(() => useLunatic(blockSource, data));

			act(() => result.current.handleChanges([{ name: 'NB', value: 2 }]));
			expect(result.current.getData(false).COLLECTED).toMatchObject({
				AGE: { COLLECTED: [null, null] },
				AGE_MISSING: { COLLECTED: null },
			});
		});

		it('truncates the responses and markers before reopening and growing', () => {
			const data = dataFromObject({
				NB: 3,
				NAME: ['Alice', 'Bob', 'Charlie'],
				AGE: [null, 27, null],
				AGE_MISSING: ['DK', null, 'RF'],
			});
			const { result, unmount } = renderHook(() => useLunatic(source, data));

			act(() => result.current.handleChanges([{ name: 'NB', value: 2 }]));
			const reduced = result.current.getData(false);
			expect(reduced.COLLECTED).toMatchObject({
				NAME: { COLLECTED: ['Alice', 'Bob'] },
				AGE: { COLLECTED: [null, 27] },
				AGE_MISSING: { COLLECTED: ['DK', null] },
			});
			unmount();

			const reopenedData = JSON.parse(
				JSON.stringify(reduced)
			) as typeof reduced;
			const { result: reopened } = renderHook(() =>
				useLunatic(source, reopenedData)
			);
			act(() => reopened.current.handleChanges([{ name: 'NB', value: 3 }]));
			expect(reopened.current.getData(false).COLLECTED).toMatchObject({
				NAME: { COLLECTED: ['Alice', 'Bob', null] },
				AGE: { COLLECTED: [null, 27, null] },
				AGE_MISSING: { COLLECTED: ['DK', null, null] },
			});
		});

		it.each([
			{ size: 1, markers: ['DK'] },
			{ size: 2, markers: ['DK', 'RF'] },
		])(
			'invalidates a cached missing-response calculation when resizing from $size to zero',
			({ size, markers }) => {
				const sourceWithCalculation: LunaticSource = {
					...source,
					variables: [
						...source.variables,
						{
							name: 'MISSING_COPY',
							variableType: 'CALCULATED',
							expression: { type: 'VTL', value: 'AGE_MISSING' },
							bindingDependencies: ['AGE_MISSING'],
						},
					],
				};
				const emptyRows = markers.map(() => null);
				const store = LunaticVariablesStore.makeFromSource(
					sourceWithCalculation,
					dataFromObject({
						NB: size,
						NAME: ['Alice', 'Bob'].slice(0, size),
						AGE: emptyRows,
						AGE_MISSING: markers,
					})
				);
				const onMarkerChange = vi.fn();
				store.on('change', ({ detail }) => {
					if (detail.name === 'AGE_MISSING') onMarkerChange(detail);
				});
				const { result } = renderHook(() =>
					useTrackChanges(true, store, (names) =>
						getQuestionnaireData(
							store,
							sourceWithCalculation.variables,
							false,
							names
						)
					)
				);
				expect(store.get('MISSING_COPY')).toEqual(markers);

				store.enqueueSet('NB', 0);
				store.commit();
				const calculatedAfterCommit = store.get('MISSING_COPY');

				expect(result.current.getChangedData(true).COLLECTED).toEqual({
					NB: { COLLECTED: 0 },
					NAME: { COLLECTED: [] },
					AGE: { COLLECTED: [] },
					AGE_MISSING: { COLLECTED: [] },
				});
				expect(onMarkerChange.mock.calls).toEqual([
					[{ name: 'AGE_MISSING', value: [], cause: 'resizing' }],
				]);
				expect(calculatedAfterCommit).toEqual([]);

				store.enqueueSet('NB', size);
				store.commit();
				expect(store.get('MISSING_COPY')).toEqual(emptyRows);
				expect(result.current.getChangedData().COLLECTED).toEqual({
					NB: { COLLECTED: size },
					NAME: { COLLECTED: emptyRows },
					AGE: { COLLECTED: emptyRows },
					AGE_MISSING: { COLLECTED: emptyRows },
				});
			}
		);

		it('clears only the linked field at the edited iteration', () => {
			const data = dataFromObject({
				NB: 2,
				AGE: [null, null],
				AGE_MISSING: ['DK', 'RF'],
			});
			const { result } = renderHook(() => useLunatic(source, data));

			act(() =>
				result.current.handleChanges([
					{ name: 'AGE', value: 27, iteration: [1] },
				])
			);
			expect(result.current.getData(false).COLLECTED).toMatchObject({
				AGE: { COLLECTED: [null, 27] },
				AGE_MISSING: { COLLECTED: ['DK', null] },
			});
			act(() =>
				result.current.handleChanges([
					{ name: 'AGE_MISSING', value: 'RF', iteration: [1] },
				])
			);
			expect(result.current.getData(false).COLLECTED).toMatchObject({
				AGE: { COLLECTED: [null, null] },
				AGE_MISSING: { COLLECTED: ['DK', 'RF'] },
			});
		});

		it('tracks a shorter marker array even if the removed value was undefined', () => {
			const data = dataFromObject({
				NB: 3,
				NAME: ['Alice', 'Bob', 'Charlie'],
				AGE: [null, null, 35],
				AGE_MISSING: ['DK', 'RF', null],
			});
			const { result } = renderHook(() =>
				useLunatic(source, data, { trackChanges: true })
			);

			act(() =>
				result.current.handleChanges([
					{ name: 'AGE_MISSING', value: undefined, iteration: [2] },
				])
			);
			expect(
				result.current.getData(false).COLLECTED?.AGE_MISSING.COLLECTED
			).toStrictEqual(['DK', 'RF', undefined]);
			result.current.resetChangedData();

			act(() => result.current.handleChanges([{ name: 'NB', value: 2 }]));
			expect(result.current.getChangedData(true).COLLECTED).toMatchObject({
				AGE: { COLLECTED: [null, null] },
				AGE_MISSING: { COLLECTED: ['DK', 'RF'] },
			});
			expect(
				result.current.getData(false).COLLECTED?.AGE_MISSING.COLLECTED
			).toEqual(['DK', 'RF']);
			expect(result.current.getChangedData().COLLECTED).toEqual({});
		});

		it('resizes a shared marker once without clearing its linked responses', () => {
			const groupedSource = structuredClone(source);
			const loop = groupedSource.components.find(
				(component) => component.componentType === 'Loop'
			)!;
			loop.components.push({
				id: 'choice',
				componentType: 'CheckboxGroup',
				page: '2.1',
				missingResponse: { name: 'CHOICE_MISSING' },
				responses: ['CHOICE_A', 'CHOICE_B'].map((name) => ({
					id: name,
					label: { type: 'VTL|MD', value: JSON.stringify(name) },
					response: { name },
				})),
			});
			for (const name of ['CHOICE_A', 'CHOICE_B', 'CHOICE_MISSING']) {
				groupedSource.variables.push({ name, variableType: 'COLLECTED' });
			}
			groupedSource.resizing = {
				NB: {
					size: 'cast(NB,integer)',
					variables: ['CHOICE_A', 'CHOICE_B', 'CHOICE_MISSING'],
				},
			};
			groupedSource.missingBlock = {
				CHOICE_A: ['CHOICE_MISSING'],
				CHOICE_B: ['CHOICE_MISSING'],
				CHOICE_MISSING: ['CHOICE_A', 'CHOICE_B'],
			};
			const onVariableChange = vi.fn();
			const data = dataFromObject({
				NB: 2,
				CHOICE_A: [null, true],
				CHOICE_B: [null, false],
				CHOICE_MISSING: ['RF', null],
			});
			const { result } = renderHook(() =>
				useLunatic(groupedSource, data, { onVariableChange })
			);

			act(() => result.current.handleChanges([{ name: 'NB', value: 3 }]));
			expect(result.current.getData(false).COLLECTED).toMatchObject({
				CHOICE_A: { COLLECTED: [null, true, null] },
				CHOICE_B: { COLLECTED: [null, false, null] },
				CHOICE_MISSING: { COLLECTED: ['RF', null, null] },
			});
			const changes = onVariableChange.mock.calls.map(([change]) => change);
			expect(changes.filter(({ name }) => name === 'CHOICE_MISSING')).toEqual([
				{
					name: 'CHOICE_MISSING',
					value: ['RF', null, null],
					cause: 'resizing',
				},
			]);
		});
	});

	describe('getData()', () => {
		let hookRef: { current: ReturnType<typeof useLunatic> };
		beforeEach(() => {
			const { result } = renderHook(() =>
				useLunatic(sourceSimpsons, undefined, {})
			);
			act(() => {
				result.current.handleChanges([
					{
						name: 'COMMENT',
						value: 'Mon commentaire',
					},
				]);
				result.current.handleChanges([{ name: 'READY', value: true }]);
			});
			hookRef = result;
		});
		it('should return every value', () => {
			expect(hookRef.current.getData(false)).toMatchSnapshot();
		});
		it('should return calculated values', () => {
			expect(hookRef.current.getData(true)).toMatchSnapshot();
		});
		it('should only return requested variables', () => {
			expect(hookRef.current.getData(false, ['COMMENT'])).toMatchSnapshot();
		});
	});

	describe('getChangedData()', () => {
		let hookRef: { current: ReturnType<typeof useLunatic> };
		beforeEach(() => {
			const { result } = renderHook(() =>
				useLunatic(sourceSimpsons, undefined, { trackChanges: true })
			);
			hookRef = result;
		});
		it('should return every value', () => {
			const data = hookRef.current.getChangedData();
			expect(data.COLLECTED).toEqual({});
		});
		it('should return changes since the last update', () => {
			act(() => {
				hookRef.current.handleChanges([
					{ name: 'COMMENT', value: 'Mon commentaire' },
					{ name: 'READY', value: true },
				]);
			});
			expect(hookRef.current.getChangedData()).toMatchObject({
				COLLECTED: {
					COMMENT: {
						COLLECTED: 'Mon commentaire',
					},
					READY: {
						COLLECTED: true,
					},
				},
			});
		});
		it('should reset changes with true parameter', () => {
			act(() => {
				hookRef.current.handleChanges([
					{ name: 'COMMENT', value: 'Mon commentaire' },
				]);
				hookRef.current.handleChanges([{ name: 'READY', value: true }]);
			});
			const data = hookRef.current.getChangedData(true);
			expect(data).toMatchObject({
				COLLECTED: {
					COMMENT: {
						COLLECTED: 'Mon commentaire',
					},
					READY: {
						COLLECTED: true,
					},
				},
			});
			expect(hookRef.current.getChangedData().COLLECTED).toEqual({});
		});
		it('should reset changes with resetChanges()', () => {
			act(() => {
				hookRef.current.handleChanges([
					{
						name: 'COMMENT',
						value: 'Mon commentaire',
					},
					{ name: 'READY', value: true },
				]);
			});
			hookRef.current.resetChangedData();
			expect(hookRef.current.getChangedData().COLLECTED).toEqual({});
			act(() => {
				hookRef.current.handleChanges([{ name: 'READY', value: false }]);
			});
			expect(hookRef.current.getChangedData().COLLECTED).toMatchObject({
				READY: {
					COLLECTED: false,
				},
			});
		});
	});

	describe('pageHasResponse', () => {
		it('should detect change on a field', () => {
			const { result } = renderHook(() =>
				useLunatic(sourceCheckboxGroup, undefined, {})
			);
			act(() => {
				result.current.handleChanges([{ name: 'NATIO1N1', value: true }]);
			});
			expect(result.current.hasPageResponse()).toBeTruthy();
		});
		it('should not detect unchecked box has a response', () => {
			const { result } = renderHook(() =>
				useLunatic(sourceCheckboxGroup, undefined, {})
			);
			act(() => {
				result.current.handleChanges([{ name: 'NATIO1N1', value: false }]);
			});
			expect(result.current.hasPageResponse()).toBeFalsy();
		});
	});

	describe('loopVariables', () => {
		it('should return an empty list when being out of a loop', () => {
			const data = {
				COLLECTED: {
					PRENOM: { COLLECTED: ['John', 'Doe', 'Marc'] },
				},
			};

			const { result } = renderHook(() =>
				useLunatic(sourcePaginatedLoop, data, {})
			);

			act(() => {
				// go outside a loop
				result.current.goToPage({ page: 3 });
			});

			expect(result.current.loopVariables).toMatchObject([]);
		});

		it('should return an empty list when being on a non paginated loop', () => {
			const data = {
				COLLECTED: {
					PRENOM: { COLLECTED: ['John', 'Doe', 'Marc'] },
				},
			};

			const { result } = renderHook(() =>
				useLunatic(sourcePaginatedLoop, data, {})
			);

			// first page is a non paginated loop
			expect(result.current.loopVariables).toMatchObject([]);
		});

		it('should return the loop dependency variables when being in the loop', () => {
			const data = {
				COLLECTED: {
					PRENOM: { COLLECTED: ['John', 'Doe', 'Marc'] },
				},
			};

			const { result } = renderHook(() =>
				useLunatic(sourcePaginatedLoop, data, {})
			);

			act(() => {
				// go inside the non paginated loop, no matter the subPage or iteration
				result.current.goToPage({ page: 2, subPage: 0, iteration: 0 });
			});

			expect(result.current.loopVariables).toMatchObject(['PRENOM']);
		});
	});

	describe('roundaboutLoopVariables', () => {
		it('should return an empty list when being outside a roundabout', () => {
			const data = {
				COLLECTED: {
					NBHAB: { COLLECTED: 2 },
				},
			};

			const { result } = renderHook(() =>
				useLunatic(sourceRoundabout, data, {})
			);

			act(() => {
				result.current.goNextPage();
			});

			expect(result.current.roundaboutLoopVariables).toMatchObject([]);
		});

		it('should return an empty list when being on the roundabout page (not in its loop)', () => {
			const data = {
				COLLECTED: {
					NBHAB: { COLLECTED: 2 },
					PRENOMS: { COLLECTED: ['John', 'Doe', 'Marc'] },
					AGE: { COLLECTED: [18, 18, 18] },
				},
			};

			const { result } = renderHook(() =>
				useLunatic(sourceRoundabout, data, {})
			);

			act(() => {
				// go to roundabout page
				result.current.goToPage({ page: 3 });
			});

			expect(result.current.roundaboutLoopVariables).toMatchObject([]);
		});

		it('should return the roundabout loop dependencies variables when being in the roundabout loop', () => {
			const data = {
				COLLECTED: {
					NBHAB: { COLLECTED: 2 },
					PRENOMS: { COLLECTED: ['John', 'Doe', 'Marc'] },
					AGE: { COLLECTED: [18, 18, 18] },
				},
			};

			const { result } = renderHook(() =>
				useLunatic(sourceRoundabout, data, {})
			);

			act(() => {
				// go inside roundabout loop, no matter the subPage or iteration
				result.current.goToPage({ page: 3, subPage: 0, iteration: 0 });
			});

			expect(result.current.roundaboutLoopVariables).toMatchObject(['PRENOMS']);
		});
	});
});
