import React from 'react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MaterialDropdown, SettingSlider, MaterialMultiSelect } from '../../components/shared/settings';

afterEach(cleanup);
describe('settings controls',()=>{
 it('uses a real labeled range input, emits numbers and supports reset',()=>{
   const change=vi.fn();
   expect(SettingSlider).not.toBe(MaterialDropdown);
   render(<SettingSlider label="Volume" value={60} min={0} max={100} step={5} unit="%" onChange={change} showReset resetValue={80}/>);
   fireEvent.change(screen.getByRole('slider',{name:'Volume'}),{target:{value:'35'}});
   expect(change).toHaveBeenLastCalledWith(35);
   fireEvent.click(screen.getByRole('button',{name:'Reset Volume'}));
   expect(change).toHaveBeenLastCalledWith(80);
 });
 it('adds and removes selections without mutating the provided value',()=>{
   const value=['chat'];
   const change=vi.fn();
   expect(MaterialMultiSelect).not.toBe(MaterialDropdown);
   render(<MaterialMultiSelect label="Notifications" value={value} options={[{value:'chat',label:'Chat'},{value:'sound',label:'Sound'}]} onChange={change}/>);
   expect(screen.getByRole('button',{name:'Chat'}).getAttribute('aria-pressed')).toBe('true');
   fireEvent.click(screen.getByRole('button',{name:'Sound'}));
   expect(change).toHaveBeenLastCalledWith(['chat','sound']);
   fireEvent.click(screen.getByRole('button',{name:'Chat'}));
   expect(change).toHaveBeenLastCalledWith([]);
   expect(value).toEqual(['chat']);
 });
 it('preserves numeric dropdown values',()=>{
   const change=vi.fn();
   render(<MaterialDropdown label="Count" value={1} options={[{value:1,label:'One'},{value:2,label:'Two'}]} onChange={change}/>);
   fireEvent.change(screen.getByRole('combobox',{name:'Count'}),{target:{value:'2'}});
   expect(change).toHaveBeenCalledWith(2);
 });
});
