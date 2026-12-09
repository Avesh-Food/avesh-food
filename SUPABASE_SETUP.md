# Avesh Food sayti

Sayt menyu va buyurtmalarni Supabase’da saqlaydi. Menyuni ko‘rish va buyurtma yuborish hammaga ochiq. Xodimlar paneli mijozlar saytiga aloqador bo‘lmagan alohida `staff.html` sahifasida joylashgan.

## Sayt ma’lumotlar bazasini ulash

1. Supabase’da loyiha yarating.
2. `supabase-setup.sql` faylini Supabase SQL Editor’da ishga tushiring. U menyu, rasm saqlash va buyurtmalar uchun jadvallar hamda ruxsat qoidalarini sozlaydi; mavjud menyuga taom turkumi, buyurtmalarga esa GPS, yetkazish haqi va sinov to‘lov usuli ustunlarini qo‘shadi. Amaldagi loyihada yangi turkumlar uchun shu faylni qayta ishga tushiring.
3. Supabase Dashboard → **Project Settings → API** bo‘limidan **Project URL** va **publishable/anon key** ni olib, `supabase-config.js` faylidagi `url` va `anonKey` qiymatlarini to‘ldiring. **`service_role` kalitini saytga hech qachon qo‘ymang.**
4. Saytni `file://` orqali emas, HTTPS manzilda yoki localhost serverida oching. Ishlab turgan domenni Supabase **Authentication → URL Configuration** bo‘limiga qo‘shing.

## Ruxsatlar va buyurtmalar

- Mijozlar menyuni ko‘rishi va buyurtma yuborishi mumkin; buyurtmalarni o‘qish va holatini o‘zgartirish xodimlar bilan cheklangan.
- Buyurtmada naqd pul yoki onlayn karta (sinov) tanlanadi. Sinov varianti haqiqiy karta to‘lovi emas: karta ma’lumoti so‘ralmaydi, pul yechilmaydi va xodimlar panelida sinov sifatida belgilanadi. Real onlayn to‘lov alohida provayder integratsiyasi talab qiladi.
- GPS joylashuvi tanlansa, yetkazib berish masofasi restoran koordinatasidan mijoz koordinatasigacha to‘g‘ri chiziq bo‘yicha hisoblanadi: 1 km uchun 5 000 so‘m. GPS ixtiyoriy; joylashuv berilmasa yetkazish haqi manzil bo‘yicha kelishiladi. Buyurtma jadvaliga yetkazish summasi va masofasini qo‘shish uchun mavjud Supabase loyihasida `supabase-setup.sql` faylini qayta ishga tushiring.
- Admin taom qo‘shayotganda turkum nomini yozadi (masalan, **Hot-dog** yoki **Cheeseburger**). Bir xil turkumdagi taomlar menyuda bitta ochiladigan bo‘limda ko‘rinadi; mavjud taomning turkumini admin ro‘yxatidan o‘zgartirish mumkin.
- Xodimlar panelidan taom va rasm qo‘shish, narxni o‘zgartirish, taomni o‘chirish yoki buyurtmani alohida bekor qilib faol ro‘yxatdan yashirish mumkin. Bekor qilingan buyurtmalar bazada saqlanadi va **Bekor qilindi** / **Barcha holatlar** filtrlaridan ko‘rinadi. Taom o‘chirilsa, unga bog‘liq buyurtmalar ham butunlay o‘chadi.
- Menyu rasmlari ommaviy ko‘rinadi, yuklash esa faqat xodimlarga ruxsat etiladi. Rasm 5 MB dan oshmasin; JPEG, PNG yoki WebP bo‘lsin.
- Buyurtma formasi mijozning ismi, telefon raqami va manzilini saqlaydi. Mijoz tugmani bosib brauzer ruxsatini bersa, bir martalik GPS nuqtasi buyurtmaga qo‘shiladi va xodim panelida Google Maps yo‘nalishi ko‘rinadi; doimiy kuzatuv yo‘q. Joylashuvni yuborish ixtiyoriy.

Taom narxini o‘zgartirish yoki o‘chirishda ruxsat xatosi chiqsa, avval xodim hisobingiz staff_users jadvaliga qo‘shilganini tekshiring. Quyidagi SQL xodimlarga narxni o‘zgartirish va taomni o‘chirishga ruxsat beradi. Taom o‘chirilganda unga bog‘liq buyurtmalar ham bazadan o‘chadi:

```sql
alter table public.menu_items enable row level security;
revoke update, delete on public.menu_items from authenticated;
grant update (price, is_available, category) on public.menu_items to authenticated;
grant delete on public.menu_items to authenticated;

drop policy if exists "Avesh staff can update menu items" on public.menu_items;
create policy "Avesh staff can update menu items"
  on public.menu_items
  for update
  to authenticated
  using ((select public.is_avesh_staff()))
  with check ((select public.is_avesh_staff()));

drop policy if exists "Avesh staff can delete menu items" on public.menu_items;
create policy "Avesh staff can delete menu items"
  on public.menu_items
  for delete
  to authenticated
  using ((select public.is_avesh_staff()));

do $$
declare
  foreign_key_name text;
begin
  for foreign_key_name in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and confrelid = 'public.menu_items'::regclass
      and contype = 'f'
  loop
    execute format('alter table public.orders drop constraint %I', foreign_key_name);
  end loop;
end
$$;

alter table public.orders
  add constraint orders_menu_item_id_fkey
  foreign key (menu_item_id)
  references public.menu_items (id)
  on delete cascade;

NOTIFY pgrst, 'reload schema';
```

So‘rov muvaffaqiyatli bajarilgach, xodimlar panelini yangilang va qayta urinib ko‘ring. Bu o‘zgarishlar faqat Supabase’dagi SQL’ni ishga tushirgandan keyin amalda qo‘llanadi. Xodim hali ro‘yxatga olinmagan bo‘lsa, quyidagi **Xodimlar paneliga kirish** qadamlarini bajaring.

## Xodimlar paneliga kirish

1. Supabase Dashboard → **Authentication → Users** bo‘limida xodim uchun hisob yarating. Xodim panelida shu hisobning elektron pochtasi va paroli bilan kiring.
2. Yangi foydalanuvchining UUID qiymatini olib, **SQL Editor**da quyidagi so‘rovni uning UUID qiymati bilan ishga tushiring:

   ```sql
   insert into public.staff_users (user_id)
   values ('XODIM-UUID');
   ```

3. Saytda `staff.html` sahifasini oching. Xodimlar paneli ochiq va ko‘rinib turganida yangi buyurtmalar har soniyada tekshiriladi; buyurtma kelganda ro‘yxat yangilanadi. Brauzer bildirishnomasini olish uchun panelda **Bildirishnomani yoqish** tugmasini bosing. Ruxsat berilmasa ham yangi buyurtma panel ichida ko‘rinadi. **Olib tashlash** tugmasi buyurtmani bekor qilib faol ro‘yxatdan yashiradi; uni o‘chirmaydi, SQL ruxsati talab qilinmaydi.

## Xodim parolini tiklash

1. Supabase **Authentication → URL Configuration** bo‘limida saytning ishchi manzilini **Redirect URLs** ro‘yxatiga qo‘shing, masalan `https://sizning-domeningiz.uz/staff.html`.
2. Supabase parollarni tiklash xatlari uchun ishlaydigan SMTP sozlamalarini yoqing. Supabase’ning sinov xatlari imkoni faqat cheklangan pochtalarga yuborilishi mumkin.
3. Xodimlar panelida **“Parolni unutdingizmi?”** havolasini bosib, hisobning elektron pochtasini kiritsin.
4. Pochtadan kelgan havolani ochib, yangi parolni ikki marta bir xil kiritsin.
